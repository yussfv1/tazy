// Ошибки, которые нашёл четвёртый независимый разбор. На каждую свой тест, чтобы она не вернулась.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { askAbout, checkAnswer } from '../src/core/ask-ai.js';
import { parseAmount, readTransactions } from '../src/core/csv.js';
import { explainAccount } from '../src/core/explain.js';
import { printOf } from '../src/core/ledger.js';
import { rowsOf } from '../src/dog/alarms.js';
import { Duty } from '../src/dog/duty.js';
import { sniff } from '../src/dog/sniff.js';
import { alarmText, isNumber, splitSecrets } from '../src/dog/talk.js';
import { VIEWS } from '../src/dog/views.js';
import { watchFile } from '../src/dog/watch-file.js';
import { Town } from '../src/fox/town.js';
import { pay, study } from './help.js';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const open = () => readTransactions(read('../data/transactions.csv')).rows;
const said = text => text.map(part => part.strong ?? part.wide ?? part).join('').replace(/\s/g, ' ');
const plain = text => text.replace(/\s/g, ' ');
/** Переводы по одному в минуту: [откуда, куда, сколько, что ещё указать]. */
const minutes = list => list.map(([from, to, amount, more], i) =>
  pay(`2026-11-01 12:${String(i).padStart(2, '0')}`, from, to, amount, more));
const card = city => ({ channel: 'card', city });

/** Месяц дежурства по одной строке. onBark(тревога, дежурство) зовём на каждый лай. */
function live(rows, onBark = () => {}) {
  const duty = new Duty(), alarms = [];
  for (const row of rows) for (const alarm of duty.add([row])) { alarms.push(alarm); onBark(alarm, duty); }
  return alarms;
}

test('«это свои» про один перевод не отключает тревоги о других схемах с тем же счётом', () => {
  const barkedAt = alarms => new Set(alarms.map(({ row }) => row.id));
  const usual = barkedAt(live(open()));
  const trusted = barkedAt(live(open(), (alarm, duty) => {
    if (alarm.row.id === 'T000693') duty.trust(rowsOf(alarm));
  }));
  assert.ok(usual.has('T000693'), 'иначе проверять нечего');
  assert.deepEqual([...usual].filter(id => !trusted.has(id)), []);
});

test('всё, что стоит в списке дел с высоким риском, пёс уже облаял', () => {
  const missed = rows => {
    const barked = new Set(live(rows).flatMap(rowsOf).map(row => row.id));
    return analyze(rows).cases.filter(({ score, rows: own }) => score >= 70 && !own.some(row => barked.has(row.id)))
      .map(({ number }) => number);
  };
  assert.deepEqual(missed(open()), []);
  assert.deepEqual(missed(new Town(5006).rows), []);
});

test('про старый перевод пёс говорит, что он старый, лает один раз и не ждёт прошедшего времени', () => {
  const rows = open(), late = [];
  const duty = new Duty();
  for (const row of rows) for (const alarm of duty.add([row])) if (alarm.row.id !== row.id) late.push(alarm);
  assert.deepEqual(late.map(({ row }) => row.id), ['T000755', 'T000753']);
  for (const alarm of late) {
    assert.equal(alarm.next, null);
    assert.match(said(alarmText(alarm)), /Перевод старый, 24 ноября, \d\d:\d\d, но странным он стал только сейчас\.$/);
  }
  const twice = live(new Town(5006).rows).filter(({ late: old }) => old).map(({ row }) => row.id);
  assert.equal(new Set(twice).size, twice.length);
});

/** Файл, который подменяют. Возвращает, что сказал пёс после каждой проверки. */
async function watched(...versions) {
  const heard = [], waits = [];
  let now = versions[0], changed = 1;
  const handle = { getFile: async () => {
    if (now === null) throw Object.assign(new Error('нет файла'), { name: 'NotFoundError' });
    const bytes = new TextEncoder().encode(now);
    return { size: bytes.length, lastModified: changed, arrayBuffer: async () => bytes.buffer };
  } };
  const stop = watchFile(handle, {
    onRows: (rows, skipped, problems) => heard.push([rows.length, skipped, problems[0]?.text]),
    onTrouble: text => heard.push(text),
    clock: { setTimeout: look => waits.push(look), clearTimeout() {} },
  });
  const settle = () => new Promise(done => { setTimeout(done, 5); });
  await settle();
  for (const version of versions.slice(1)) {
    if (version !== now) { now = version; changed++; }
    waits.shift()();
    await settle();
  }
  stop();
  return heard;
}

test('слежка: про пропущенные строки и про сломанный файл пёс говорит сразу', async () => {
  const good = read('files/one-row.csv'), bad = read('files/amount-bad.csv'), broken = read('files/no-amount.csv');
  const [first, second, third, fourth] = await watched(good, bad, broken, broken, good);
  assert.deepEqual(first.slice(0, 2), [1, 0]);
  assert.ok(second[1] > 0 && second[2], 'сколько строк пропустили и почему');
  assert.match(third, /^Не могу прочитать файл, новых переводов пока не вижу\. /);
  assert.deepEqual(fourth.slice(0, 2), [1, 0], 'файл починили: читаем снова');
});

test('слежка: недописанный файл ещё не беда, а пропавший и вернувшийся читаем заново', async () => {
  const good = read('files/one-row.csv'), half = read('files/only-header.csv');
  assert.equal((await watched(good, half, good)).filter(item => typeof item === 'string').length, 0);
  const heard = await watched(good, null, good);
  assert.equal(heard[1], 'Файл пропал: его удалили или переименовали.');
  assert.equal(heard.length, 3);
});

test('слежка: в окошке видно, что файл читается не весь', () => {
  const { title, text } = VIEWS.doze({}, { file: 'x.csv', result: study([]), watching: true, trouble: 'Строка 3.' });
  assert.equal(title, 'Файл читается не весь');
  assert.deepEqual(text, ['Строка 3.']);
});

test('лжеброкер: одинаковый первый взнос не прячет тропу под видом сбора на подарок', () => {
  const people = [...'АБВГДЕЖЗИ'], at = (i, minute) => `2026-11-10 ${10 + i}:${minute}`;
  const rows = people.flatMap((id, i) => [
    ...usual(id), pay(at(i, 10), id, 'первый', 20_000), pay(at(i, 40), id, 'второй', 150_000 + i * 7_300),
  ]);
  const { cases, rows: all } = study(rows), scheme = all.filter(({ to }) => to === 'первый' || to === 'второй');
  assert.deepEqual(cases.map(({ kind }) => kind), ['path']);
  assert.equal(scheme.filter(({ risk }) => risk.score >= 70).length, 18);
  // те же одинаковые взносы без второго шага остаются сбором на подарок
  const gift = study(rows.filter(({ to }) => to !== 'второй'));
  assert.equal(gift.cases.length, 0);
});

const usual = id =>
  ['02', '04', '05', '07'].map((day, i) => pay(`2026-11-${day} 1${i}:20`, id, `друг ${id}`, 5_000 + i * 100));

test('время банкомата берём у самого банкомата, а не у последней строки дела', () => {
  const buyers = [...'ЕЖЗИКЛМНО'].map((id, i) =>
    pay(`2026-11-0${i + 1} 12:00`, id, 'магазин', 3_000 + i * 700, { channel: 'card', city: 'Шымкент' }));
  const { cases } = study([
    ...buyers, pay('2026-11-10 18:08', 'A', 'магазин', 14_400, card('Шымкент')),
    pay('2026-11-10 18:46', 'A', 'касса', 50_000, { channel: 'atm', city: 'Уральск' }), pay('2026-11-10 19:24', 'A', 'магазин', 9_900, card('Уральск')),
  ]);
  assert.deepEqual(cases.map(({ kind }) => kind), ['teleport']);
  assert.match(plain(cases[0].now.text), /^50 000 ₸ ушли через банкомат 10 ноября, 18:46\./);
});

test('один расход не вычитаем из двух дел сразу', () => {
  const { cases, accounts } = analyze(open()), id = 'ACC0097';
  const own = cases.filter(({ rows }) => rows.at(-1).to === id);
  const came = own.map(({ rows }) => rows.filter(({ to }) => to === id).reduce((sum, { amount }) => sum + amount, 0));
  const spent = own.reduce((sum, { now }, i) => sum + came[i] - now.left, 0);
  const first = Math.min(...own.flatMap(({ rows }) => rows.filter(({ to }) => to === id).map(({ time }) => time)));
  const sent = accounts.get(id).out.filter(({ time }) => time >= first).reduce((sum, { amount }) => sum + amount, 0);
  assert.equal(own.length, 2);
  assert.equal(spent, sent);
});

test('если платили несколько дней, вопрос не называет только первый', () => {
  const { accounts } = analyze(open()), ask = id => plain(explainAccount(accounts.get(id)).questions[0]);
  assert.equal(ask('ACC0126'), 'С 10 по 11 ноября вам прислали деньги 11 человек. За что они платили?');
  assert.match(ask('ACC0089'), /^С 22 по 23 ноября /);
});

test('у каждой фразы о счёте свои переводы и своё время', () => {
  const payers = [...'АБВГД'].map((id, i) => pay(`2026-11-10 1${i}:05`, id, 'сборщик', 90_000 + i * 1_700));
  const rows = [
    ...payers, pay('2026-11-10 14:30', 'сборщик', 'X', 200_000), pay('2026-11-10 14:50', 'сборщик', 'X', 240_000),
  ];
  const { cases, accounts } = study(rows);
  assert.equal(cases[0].kind, 'collector');
  const facts = explainAccount(accounts.get('X')).facts.map(({ text }) => plain(text));
  assert.ok(facts.some(text => text.startsWith('10 ноября, 14:30') && text.includes('200 000')), facts.join('\n'));
  assert.ok(facts.some(text => text.startsWith('10 ноября, 14:50') && text.includes('240 000')), facts.join('\n'));
});

test('деньги ушли от сборщика дальше: причина не говорит, что люди платили сюда', () => {
  const victims = [...'АБВГ'].flatMap((id, i) => [
    ...usual(id), pay(`2026-11-10 1${i}:00`, id, 'сборщик', 100),
    pay(`2026-11-10 1${i}:09`, id, 'сборщик', 180_000 + i * 9_000),
  ]);
  const { rows, kinds } = study([...victims, pay('2026-11-10 13:30', 'сборщик', 'X', 600_000)]);
  assert.deepEqual(kinds, ['copy']);
  const reason = to => plain(rows.find(row => row.to === to && row.risk.score >= 70).risk.reasons[0].text);
  assert.match(reason('сборщик'), /^4 человека отправили на счёт сборщик сначала мелочь/);
  assert.match(reason('X'),
    /^Деньги пошли дальше с этого счёта, а собрали их так: 4 человека отправили на счёт сборщик/);
});

test('телепорт: на экране два разных города, даже если перед прыжком был ещё платёж', () => {
  const life = ['01', '02', '03'].map(day => pay(`2026-11-${day} 12:00`, 'A', 'Y', 5_000, card('Актобе')));
  const away = ['Шымкент', 'Шымкент', 'Актобе', 'Шымкент'].map((city, i) =>
    pay(`2026-11-10 12:${i}5`, 'A', 'XYZX'[i], 9_000 + i * 700, card(city)));
  const { cases: [item], accounts } = study([...life, ...away]);
  assert.equal(item.rows[0].city, item.rows[1].city, 'иначе проверять нечего');
  const { picture } = VIEWS.alarm({ alarm: { item, row: item.rows.at(-1), trail: item.rows, accounts } });
  assert.deepEqual([picture.cities.from.city, picture.cities.to.city], ['Шымкент', 'Актобе']);
});

test('посторонний перевод перед дележом не обрывает цепочку', () => {
  const scores = rows => study(rows).rows.map(({ risk }) => risk.score);
  const chain = [['A', 'B', 100_000], ['B', 'C', 96_000]], split = [['C', 'D', 47_000], ['C', 'E', 45_000]];
  assert.ok(scores(minutes([...chain, ...split])).every(score => score >= 70));
  const [first, second, extra, ...parts] = scores(minutes([...chain, ['C', 'X', 10_000], ...split]));
  assert.ok([first, second, ...parts].every(score => score >= 70), String([first, second, extra, ...parts]));
  assert.ok(extra < 40);
});

test('пробел внутри числа разделяет только тысячи', () => {
  for (const text of ['100 20', "100'2", '1 00', '12 3456']) assert.equal(parseAmount(text), null, text);
  for (const [text, amount] of [
    ['49 900', 49_900], ['1 234 567', 1_234_567], ["10'000", 10_000], ['49 900,50 ₸', 49_900.5],
  ])
    assert.equal(parseAmount(text), amount, text);
});

test('ответ нейросети: валюта перед числом и выдуманный короткий счёт', () => {
  const { accounts } = analyze(open()), question = askAbout(accounts.get('ACC0162'));
  const wrong = text => checkAnswer(text, question).wrong.map(plain);
  assert.deepEqual(wrong('[С1] получил ₸85 на счёт 100 [П1].'), ['₸85', '100']);
  assert.deepEqual(wrong('Прислали $100.'), ['$100']);
});

test('пёс узнаёт номер, который кончается скобкой', () => {
  const book = study(minutes([['ACC123', 'B', 1_000], ['ACC123 (789)', 'B', 1_000]]));
  assert.deepEqual(sniff('Проверьте ACC123 (789), пожалуйста', book).accounts, ['ACC123 (789)']);
  assert.deepEqual(sniff('Проверьте (ACC123), пожалуйста', book).accounts, ['ACC123']);
});

test('длинный номер из одиннадцати кусков скрываем целиком', () => {
  const id = 'KZ 12 34 56 78 90 12 34 56 78 90', { accounts } = study([pay('2026-11-10 12:00', id, 'B', 1_000)]);
  const parts = splitSecrets(`${id} отправил деньги`, word => isNumber(word, { accounts, rows: [] }));
  assert.equal(parts.filter(({ secret }) => !secret).map(({ text }) => text ?? '').join('').includes('12'), false);
});

test('предоплата: не говорим, что все прошли все шаги, если это не так', () => {
  const sums = { X: 1_000, Y: 2_000, Z: 5_000, W: 12_000 }, story = plan => {
    const rows = Object.entries(plan).flatMap(([id, steps], i) => [...steps].map((step, k) =>
      pay(`2026-11-1${i} 12:0${k}`, id, 'продавец', sums[step])));
    const { cases } = study(rows);
    assert.equal(cases[0].kind, 'copy');
    return plain(cases[0].story);
  };
  assert.match(story({ А: 'XYZ', Б: 'XYZW', В: 'XYZW', Г: 'YZW' }), /Кто-то прошёл не все шаги\./);
  assert.doesNotMatch(story({ А: 'XYZW', Б: 'XYZW', В: 'XYZW', Г: 'XYZW' }), /не все шаги/);
});

test('один и тот же перевод прочитали дважды: тревога одна', () => {
  const rows = open(), duty = new Duty(rows.slice(0, 700));
  const first = duty.reread(rows.slice(0, 760)).map(({ row }) => printOf(row));
  assert.ok(first.length);
  assert.deepEqual(duty.reread(rows.slice(0, 760)), []);
});
