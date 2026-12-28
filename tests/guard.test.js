// Ночной сторож: видит новые переводы в файле и папке, пишет понятные письма и не болтает лишнего.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { Duty } from '../src/dog/duty.js';
import { awakeBy } from '../tools/guard/awake.mjs';
import { Guard } from '../tools/guard/guard.mjs';
import { alarmLetter, firstLetter, morningLetter, pathOf } from '../tools/guard/letters.mjs';
import { explain, isAddress, postOf, sendMail } from '../tools/guard/mail.mjs';
import { placeOf } from '../tools/guard/place.mjs';
import { Postbox } from '../tools/guard/postbox.mjs';

const text = readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8'), [header, ...lines] = text.trim().split(/\r?\n/);
const { rows } = readTransactions(text);
/** Все тревоги за месяц, как их увидел бы сторож: перевод за переводом. */
const duty = new Duty(), barks = rows.map(row => duty.add([row])).filter(news => news.length);
const chain = barks.filter(([{ item }]) => item.rows.some(row => ['T000743', 'T000744', 'T000745', 'T000755'].includes(row.id)));

/** Почтовый сервер понарошку. talk: что ему сказали, letters: письма, которые он принял. */
async function post({ password = 'secret', busy = 0 } = {}) {
  const talk = [], letters = [];
  const server = net.createServer(socket => {
    let left = '', data = null;
    socket.write('220 test ready\r\n');
    socket.on('error', () => {});
    socket.on('data', part => {
      left += part;
      for (let end; (end = left.indexOf('\r\n')) >= 0;) {
        const line = left.slice(0, end);
        left = left.slice(end + 2);
        if (data) { if (line === '.') { letters.push(data.join('\r\n')); data = null; socket.write('250 ok\r\n'); } else data.push(line); continue; }
        talk.push(line);
        const word = line.split(' ')[0];
        if (word === 'EHLO') socket.write('250-test\r\n250-SIZE 1000000\r\n250 AUTH PLAIN\r\n');
        else if (word === 'AUTH') {
          const right = Buffer.from(line.split(' ')[2], 'base64').toString() === `\0dog@test.kz\0${password}`;
          socket.write(right ? '235 ok\r\n' : '535 5.7.8 bad password\r\n');
        }
        else if (word === 'MAIL' && busy-- > 0) socket.write('451 try later\r\n');
        else if (word === 'DATA') { data = []; socket.write('354 go\r\n'); }
        else if (word === 'QUIT') { socket.write('221 bye\r\n'); socket.end(); }
        else socket.write('250 ok\r\n');
      }
    });
  });
  await new Promise(ready => server.listen(0, '127.0.0.1', ready));
  return {
    talk, letters, mail: { server: '127.0.0.1', port: server.address().port, user: 'dog@test.kz', password: 'secret' }, close: () => server.close(),
  };
}
const words = letter => letter.split(/\r\n--tazy-[^\r]+/).filter(part => part.includes('base64\r\n\r\n'))
  .map(part => Buffer.from(part.split('\r\n\r\n')[1], 'base64').toString());
const subjectOf = letter => [...letter.match(/Subject: ([\s\S]*?)\r\n\S/)[1].matchAll(/=\?UTF-8\?B\?(.*?)\?=/g)]
  .map(([, code]) => Buffer.from(code, 'base64').toString()).join('');

test('письмо доходит целым: русская тема, текст и вид для почты', async () => {
  const server = await post(), letter = alarmLetter(chain[0], { numbers: true });
  await sendMail(server.mail, letter);
  server.close();
  const [got] = server.letters;
  assert.equal(subjectOf(got), letter.subject);
  assert.deepEqual(words(got), [letter.text, letter.html]);
  assert.ok(got.split('\r\n').every(line => line.length <= 998 && /^[\x20-\x7e]*$/.test(line)), 'в письме только простые символы');
  assert.deepEqual(
    server.talk.filter(line => /^(MAIL|RCPT)/.test(line)), ['MAIL FROM:<dog@test.kz>', 'RCPT TO:<dog@test.kz>'], 'письмо идёт только самому человеку'
  );
});

test('с неверным паролем говорит, что нужен пароль приложения, а сам пароль не показывает', async () => {
  const server = await post();
  const problem = await sendMail({ ...server.mail, password: 'мой-пароль' }, firstLetter({ count: 1, found: 0 })).catch(error => error);
  server.close();
  assert.match(explain(problem), /пароль приложения/);
  assert.doesNotMatch(`${problem.stack} ${explain(problem)}`, /мой-пароль/);
  assert.equal(server.letters.length, 0);
});

test('без связи письмо не теряется и уходит позже', async () => {
  let now = 0, broken = true;
  const sent = [], news = [];
  const box = new Postbox({
    send: async letter => { if (broken) throw Object.assign(new Error('x'), { code: 'ENOTFOUND' }); sent.push(letter); },
    onNews: ({ problem }) => news.push(problem ? explain(problem) : 'ушло'), now: () => now,
  });
  box.bark(chain[0]);
  await box.tick();
  await box.tick();
  assert.deepEqual(news, ['Нет связи с почтой.'], 'не долбит почту каждую секунду');
  broken = false; now += 60_000;
  await box.tick();
  assert.equal(sent.length, 1);
});

test('десять тревог подряд это не десять писем', async () => {
  let now = 0;
  const sent = [], box = new Postbox({ send: async letter => { sent.push(letter); }, now: () => now });
  for (const news of barks.slice(0, 11)) { box.bark(news); await box.tick(); now += 1000; }
  assert.equal(sent.length, 1, 'первая тревога уходит сразу');
  now += 120_000;
  await box.tick();
  assert.equal(sent.length, 2, 'остальные одним письмом');
  assert.match(sent[1].subject, /опасных случа/);
});

test('когда деньги идут дальше, пёс пишет, что след продолжился', async () => {
  let now = 0;
  const sent = [], box = new Postbox({ send: async letter => { sent.push(letter); }, now: () => now });
  for (const news of chain) { box.bark(news); await box.tick(); now += 20 * 60_000; }
  assert.equal(sent.length, chain.length);
  assert.doesNotMatch(sent[0].text, /уже писал/);
  assert.match(sent[1].text, /Об этом следе я уже писал/);
});

test('сумм и номеров счетов в письме нет, пока человек не разрешил', () => {
  for (const news of barks) {
    const { subject, text: body, html } = alarmLetter(news);
    for (const place of [subject, body, html]) assert.doesNotMatch(place, /ACC\d|T\d{6}|₸|undefined|NaN/, place);
  }
  assert.match(alarmLetter(chain[1], { numbers: true }).text, /ACC0162/);
});

test('путь в письме: деньги шли по очереди, сразу многим или к одному', () => {
  const steps = text => text.split(' ').map(([from, to]) => ({ from, to }));
  assert.equal(pathOf(steps('AB BC')), 'A → B → C');
  assert.equal(pathOf(steps('AB AC AB')), 'A → B, C');
  assert.equal(pathOf(steps('AC BC')), 'A, B → C');
  assert.equal(pathOf(steps('AB AC BD CD')), 'A → B, A → C, B → D, C → D');
  assert.equal(pathOf(steps('AZ BZ CZ DZ EZ FZ GZ HZ')), 'A, B, C, D, E, F и ещё 2 → Z');
});

test('в письмах нет ссылок, вложений и обвинений', () => {
  const all = [
    ...barks.map(news => alarmLetter(news, { numbers: true })), alarmLetter(barks.flat()), firstLetter({ count: 1000, found: 27 }),
    morningLetter({ came: 5, barked: 1 }), morningLetter({ came: 0, barked: 0 }),
  ];
  for (const letter of all) {
    assert.doesNotMatch(JSON.stringify(letter), /https?:|<a |<img|виновен|преступник|\.\./i);
    assert.ok(letter.subject.length < 90, letter.subject);
  }
});

test('чужой текст из файла не становится кодом в письме', () => {
  const [{ item, ...alarm }] = chain[0], evil = { ...item, title: '<img src=x onerror=alert(1)>' };
  assert.doesNotMatch(alarmLetter([{ ...alarm, item: evil }]).html, /<img/);
});

test('сторожит папку: видит новую строку, новую выписку и не считает один перевод дважды', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'tazy-')), day = lines.filter(line => line.split(',')[1] >= '2026-11-24 11:45');
  const save = (name, list) => writeFileSync(join(folder, name), `${[header, ...list].join('\n')}\n`);
  const seen = [], barked = [], trouble = [], past = lines.filter(line => !day.includes(line));
  try {
    save('a.csv', past);
    const guard = new Guard(
      placeOf(folder), { on: { rows: news => seen.push(...news), bark: news => barked.push(...news), trouble: words => trouble.push(words) } }
    );
    assert.deepEqual(await guard.start(), { count: past.length, found: analyze(readTransactions([header, ...past].join('\n')).rows).cases.length });
    await guard.look();
    assert.equal(seen.length, 0, 'про старые переводы молчит');
    save('a.csv', [...past, day[0]]);
    await guard.look();
    assert.deepEqual(seen.map(({ row, bark }) => [row.id, bark]), [['T000743', true]]);
    assert.equal(barked.length, 1);
    save('b.csv', day.slice(0, 2));
    await guard.look();
    assert.deepEqual(seen.map(({ row }) => row.id), ['T000743', 'T000744'], 'первый перевод есть в обеих выписках');
    writeFileSync(join(folder, 'чужой.csv'), 'имя,телефон\n');
    await guard.look(); await guard.look();
    assert.equal(trouble.length, 1, 'о плохом файле говорит один раз');
    assert.match(trouble[0], /чужой\.csv: В файле не хватает колонок/);
    assert.deepEqual(guard.take(), { came: 2, barked: 2, lost: 0, blind: 1 });
  } finally { rmSync(folder, { recursive: true }); }
});

test('просит компьютер не спать только там, где умеет', () => {
  assert.match(awakeBy('win32', 42).args.join(' '), /SetThreadExecutionState/);
  assert.deepEqual(awakeBy('darwin', 42), { program: 'caffeinate', args: ['-i', '-w', '42'] }, 'на Mac просьба кончится вместе со сторожем');
  assert.equal(awakeBy('linux', 42), null);
});

test('знает, где взять пароль приложения, и узнаёт адрес почты', () => {
  for (const address of ['a@gmail.com', 'a@mail.ru', 'a@bk.ru', 'a@yandex.kz', 'a@ya.ru', 'a@icloud.com']) assert.ok(postOf(address)?.how, address);
  assert.equal(postOf('a@notgmail.com.kz'), null);
  assert.ok(isAddress('dog@test.kz'));
  for (const bad of ['', 'dog', 'a b@test.kz', 'a@test.kz>\r\nRCPT TO:<b@test.kz', '<a@test.kz>']) assert.ok(!isAddress(bad), bad);
});
