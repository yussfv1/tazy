// Шестой разбор: разговор с псом, письма сторожа, игра и подписи на графе.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { analyze } from '../src/core/analyze.js';
import { askAbout, checkAnswer } from '../src/core/ask-ai.js';
import { readTransactions } from '../src/core/csv.js';
import { total } from '../src/core/ledger.js';
import { SIGNS } from '../src/core/signs/index.js';
import { HOUR } from '../src/core/words.js';
import { Duty } from '../src/dog/duty.js';
import { splitSecrets } from '../src/dog/talk.js';
import { lookAtWindow } from '../src/eyes/look.js';
import { chase, hide } from '../src/fox/plan.js';
import { layout } from '../src/graph/layout.js';
import { caseGraph } from '../src/graph/picture.js';
import { askedAbout } from '../src/mind/asked.js';
import { reply } from '../src/mind/reply.js';
import { byKey, withKey } from '../src/ui/moved.js';
import { Guard } from '../tools/guard/guard.mjs';
import { alarmLetter, morningLetter } from '../tools/guard/letters.mjs';
import { placeOf } from '../tools/guard/place.mjs';
import { pay, study } from './help.js';
import { Postbox } from '../tools/guard/postbox.mjs';

const { rows } = readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8')), result = analyze(rows);
const WORLD = {
  result, crypto: null, file: 'transactions.csv', now: Date.UTC(2026, 11, 28, 12), subject: null, marked: [], shown: null, watching: false,
  waiting: 0, above: false, looking: null, hide: false, speaking: false, limit: 70, eyes: 'видит только файл transactions.csv',
  can: { watch: true, above: true, hear: true, speak: true, install: false },
};
const plain = text => text.replace(/[\u00A0\u202F]/g, ' ');
const ask = (question, world = {}) => reply(question, { ...WORLD, ...world });
const said = (question, world) => { const { say, more } = ask(question, world); return plain([say, ...more].join(' ')); };

test('вопрос про оценку не меняет порог лая, а просьба меняет', () => {
  for (const question of ['почему риск 88 а не 100?', 'откуда взялся риск 75', 'почему оценка 85']) {
    for (const subject of [null, { type: 'case', id: 1 }]) {
      const { topic, act } = ask(question, { subject });
      assert.notEqual(topic, 'limit', question);
      assert.ok(!act || !JSON.stringify(act).includes('limit'), question);
    }
  }
  assert.equal(ask('Лай только если риск от 88').topic, 'limit');
});

test('«кто получил больше всех» это сумма по счёту, а не самый крупный перевод', () => {
  for (const [question, side] of [['Кто получил больше всех?', 'to'], ['Кто отправил больше всех?', 'from']]) {
    const sums = [...new Set(rows.map(row => row[side]))].map(id => [id, total(rows.filter(row => row[side] === id))]).sort((a, b) => b[1] - a[1]);
    const { topic, subject } = ask(question);
    assert.equal(topic, 'leaders');
    assert.equal(subject.id, sums[0][0], question);
    assert.ok(said(question).includes(plain(sums[0][1].toLocaleString('ru-RU'))), said(question));
  }
});

test('чем платят, в какие часы, ночью: числа такие же, как в таблице', () => {
  const bad = rows.map(row => row.id).map(id => result.rows.find(row => row.id === id)).filter(({ risk }) => risk.score >= 70);
  const hours = Array.from({ length: 24 }, (_, hour) => bad.filter(({ time }) => new Date(time).getUTCHours() === hour).length);
  assert.ok(said('В какие часы чаще мошенничают?').includes(`${Math.max(...hours)} из ${bad.length}`), said('В какие часы чаще мошенничают?'));
  assert.ok(said('Чем чаще всего платят?').includes(`${rows.filter(({ channel }) => channel === 'mobile').length} из 1000`), said('Чем чаще всего платят?'));
  const night = result.rows.filter(({ time }) => { const hour = new Date(time).getUTCHours(); return hour >= 23 || hour < 6; });
  assert.ok(said('сколько ночных переводов').includes(`${night.length} переводов`), said('сколько ночных переводов'));
  assert.match(said('что было ночью 23 ноября'), /23 ноября, ночью/);
  assert.equal(ask('сколько ночных серий').topic, 'kinds');
});

test('два счёта: связаны они или нет', () => {
  assert.match(said('Связаны ли счета ACC0162 и ACC0148?'), /^Да, связаны: ACC0148 отправил на ACC0162 464 900 ₸/);
  assert.match(said('Связаны ли ACC0162 и ACC0003?'), /^Нет/);
});

test('на чужом языке пёс честно говорит, что понимает по-русски', () => {
  for (const question of ['What is the risk of this account?', 'Бұл шот қауіпті ме?']) assert.equal(ask(question).topic, 'foreign', question);
  for (const question of ['что с kaspi', 'ACC0162', 'explain ACC0162']) assert.notEqual(ask(question).topic, 'foreign', question);
});

test('пёс знает каждую схему: и в разговоре, и в письме сторожа без сумм', () => {
  const names = SIGNS.flatMap(({ finds }) => finds).filter(({ id, weight }) => id !== 'small' && weight >= 50);
  assert.ok(names.length > 14, 'схем мало, проверка пропустила бы новую');
  const [alarm] = new Duty().add(rows.slice(0, 760)).slice(0, 1);
  for (const { id, name } of names) {
    assert.equal(askedAbout(`что такое ${name.toLowerCase()}`, result).kind, id, name);
    assert.ok(said(`что такое ${name.toLowerCase()}`).startsWith(`${name}: `), name);
    const letter = JSON.stringify(alarmLetter([{ ...alarm, item: { ...alarm.item, kind: id } }]));
    assert.doesNotMatch(letter, /undefined|null/, name);
  }
});

test('письмо ждёт очереди, а файл изменился: уйдёт то, что пёс думает теперь', async () => {
  const letters = [], box = new Postbox({ send: async letter => letters.push(letter) }), [alarm] = new Duty().add(rows.slice(0, 760));
  box.bark([alarm]);
  box.refresh(() => null); // всё объяснилось: это были свои
  await box.tick();
  assert.equal(letters.length, 0);
});

test('веер с давно молчавшего счёта: 900 000 ₸ десяти людям пёс ловит в самом начале', () => {
  const plan = { sum: 900_000, parts: 10, middlemen: 3, wait: 24 * HOUR, fee: 0.05, end: 'atm', fresh: true };
  const barks = Array.from({ length: 30 }, (_, i) => chase(plan, 100 + i * 37).bark);
  assert.ok(barks.filter(bark => bark?.step <= 4).length >= 26, barks.map(bark => bark?.step ?? '—').join());
});

test('веер: у счёта и раньше бывали суммы по 25 000 ₸, но сразу восьми новым людям по 90 000 ₸ он не платил', () => {
  const past = Array.from({ length: 6 }, (_, i) => pay(`2026-11-0${i + 1} 12:00`, 'A', `друг ${i % 2}`, 25_000));
  const fan = count => Array.from({ length: count }, (_, i) => pay(`2026-11-10 1${Math.floor(i / 3)}:${10 + i % 3 * 15}`, 'A', `новый ${i}`, 90_000));
  assert.deepEqual(study([...past, ...fan(8)]).kinds, ['fan']);
  assert.deepEqual(study([...past, ...fan(6)]).kinds, []);
});

test('на ровной цепочке рядом с суммой помещается время, даже когда сбоку открыт разговор', () => {
  const chain = result.cases.find(({ kind, rows: own }) => kind === 'chain' && own.length === 5);
  for (const width of [500, 560, 770]) {
    const { links } = layout(caseGraph(result, chain), width);
    assert.deepEqual(links.map(({ label }) => label.lines.length), [2, 2, 2, 2, 2], `доска ${width}`);
  }
});

test('«не отмечай» и «сними отметку» не ставят отметку, а чужой номер не подменяется открытым делом', () => {
  const open = { subject: { type: 'case', id: 4 } };
  for (const question of ['Не отмечай дело 4 для проверки', 'не надо отмечать это', 'Отметь T999999 для проверки']) {
    assert.equal(ask(question, open).now, null, question);
  }
  assert.deepEqual(ask('сними отметку с дела 4', { ...open, marked: [{ type: 'case', id: 4 }] }).now, { what: 'mark', on: false, type: 'case', id: 4 });
  assert.equal(ask('Отметь дело 4 для проверки').now.on, true);
  assert.equal(ask('не открывай это дело', open).now, null);
});

test('переводы между счетами, от счёта и на счёт это разные переводы', () => {
  assert.match(said('Покажи опасные переводы между ACC0158 и ACC0093'), /Друг другу они не платили/);
  const from = ask('Покажи опасные переводы от ACC0162').items, to = ask('Покажи опасные переводы на счёт ACC0162').items;
  assert.deepEqual([from, to].map(items => items.filter(({ type }) => type === 'row').map(({ id }) => id)), [['T000748'], ['T000744']]);
});

test('ждать следующий перевод пёс предлагает, только когда деньги шли по счетам друг за другом', () => {
  const split = result.cases.find(({ kind }) => kind === 'split').number;
  assert.doesNotMatch(said(`Сколько времени осталось по делу ${split}?`), /лежали на каждом счёте/);
});

test('год в вопросе: 24 ноября 2025 года в файле нет', () => {
  assert.match(said('Что было 24 ноября 2025 года?'), /^24 ноября 2025 года: таких переводов в файле нет/);
  assert.match(said('Что было 24 ноября 2026 года?'), /38 переводов/);
  assert.equal(ask('Какая погода в Алматы?').topic, 'other');
});

test('прячем суммы и в черновике письма, где пробелы обычные', () => {
  const { draft } = ask('Напиши письмо про дело 4'), shown = splitSecrets(draft.text, id => result.accounts.has(id)).filter(({ secret }) => !secret);
  assert.match(draft.text, /476 000 ₸/);
  assert.doesNotMatch(shown.map(({ text }) => text).join('•'), /\d ₸|ACC\d/);
});

test('старая кнопка в разговоре не отметит другое дело', () => {
  const before = analyze(rows.slice(0, 357)), [item] = before.cases, target = withKey({ type: 'case', id: item.number }, item);
  const without = { ...result, cases: result.cases.filter(other => !other.rows.some(({ id }) => id === item.rows[0].id)) };
  assert.equal(byKey(target, before).id, item.number);
  assert.equal(byKey(target, without).id, null);
});

test('выдуманный номер счёта видно и после двоеточия', () => {
  const { data, marks } = askAbout(result.accounts.get('ACC0162'));
  assert.deepEqual(checkAnswer('[С1] получил на счёт: 100 от клиента [П1].', { data, marks }).wrong, ['100']);
  assert.deepEqual(checkAnswer('[С1] получил на счёт: 464 900 ₸ [П1].', { data, marks }).wrong, []);
});

test('точка с запятой между колонками, а в суммах запятая: 1 500,000 это полторы тысячи', () => {
  const text = ['transaction_id;timestamp;sender_account;receiver_account;amount', 'T1;2026-11-14 10:00;A;B;1 500,000', 'T2;2026-11-14 11:00;A;B;500,000'].join('\n');
  assert.deepEqual(readTransactions(text).rows.map(({ amount }) => amount), [1500, 500]);
});

test('в игре деньги не появляются из воздуха: части дают ровно ту сумму, что украли', () => {
  for (const parts of [1, 3, 7, 12]) {
    const { town, got } = hide({ sum: 50_000, parts, middlemen: 1, wait: 300_000, fee: 0.01, end: 'atm', fresh: true }, 1);
    const own = town.rows.filter(({ id }) => town.truth.has(id)), first = own.filter(({ from }) => from === own[0].from);
    assert.equal(total(first), 50_000, `частей ${parts}`);
    assert.ok(got < 50_000, `дошло ${got}`);
  }
});

test('окно не осталось под присмотром, если браузер не смог его показать', async () => {
  const log = [], track = { stop: () => log.push('окно'), getSettings: () => ({ displaySurface: 'window' }), addEventListener: () => {}, label: '' };
  const video = { play: async () => { throw new Error('не вышло'); } }, old = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getDisplayMedia: async () => ({ getVideoTracks: () => [track] }) } } });
  globalThis.document = { getElementById: () => null };
  globalThis.Worker = class { postMessage() {} terminate() { log.push('глаза'); } };
  try {
    const clock = { document: { createElement: () => video }, setTimeout, clearTimeout };
    await assert.rejects(lookAtWindow(['ACC1'], { onSee: () => {}, clock }), /не вышло/);
  } finally {
    Object.defineProperty(globalThis, 'navigator', old);
    delete globalThis.document;
    delete globalThis.Worker;
  }
  assert.deepEqual(log, ['окно', 'глаза']);
});

test('сторож: одинаковые номера в двух выписках это разные переводы, и номера потом не меняются', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'tazy-')), head = 'transaction_id,timestamp,sender_account,receiver_account,amount\n';
  try {
    const place = placeOf(folder);
    writeFileSync(join(folder, 'b.csv'), `${head}T1,2026-11-14 10:00,A,B,500\n`);
    assert.deepEqual((await place.look()).rows.map(({ id }) => id), ['T1']);
    writeFileSync(join(folder, 'a.csv'), `${head}T1,2026-11-15 10:00,C,D,700\n`); // по алфавиту он раньше, но пёс уже знает прежний T1
    assert.deepEqual((await place.look()).rows.map(({ id }) => id), ['T1', 'a T1']);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test('сторож: строку с ошибкой он называет, и утреннее письмо о ней помнит', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'tazy-')), file = join(folder, 'v.csv'), said = [];
  const head = 'transaction_id,timestamp,sender_account,receiver_account,amount\nT1,2026-11-14 10:00,A,B,500\n';
  try {
    writeFileSync(file, head);
    const guard = new Guard(placeOf(file), { on: { rows: () => {}, bark: () => {}, trouble: text => said.push(text) } });
    await guard.start();
    writeFileSync(file, `${head}T2,2026-11-14 11:00,A,B,?\n`);
    await guard.look();
    await guard.look();
    assert.equal(said.length, 1);
    assert.match(plain(said[0]), /v\.csv: 1 строку не прочитал\. Строка 3: T2/);
    assert.match(plain(morningLetter(guard.take()).text), /1 строку в таблице я не прочитал/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
