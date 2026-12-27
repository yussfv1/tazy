// Дежурство: пёс видит переводы по одному и не знает будущего.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readTransactions } from '../src/core/csv.js';
import { analyze } from '../src/core/analyze.js';
import { nextStep, trailTo } from '../src/core/next.js';
import { MINUTE, clock } from '../src/core/words.js';
import { Duty } from '../src/dog/duty.js';
import { ShowClock, pickShow } from '../src/dog/show.js';
import { Alarms, rowsOf } from '../src/dog/alarms.js';
import { alarmText } from '../src/dog/talk.js';
import { sniff } from '../src/dog/sniff.js';
import { pay, usualLife } from './help.js';

const { rows } = readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8'));
const { cases } = analyze(rows);
const duty = new Duty(), barks = new Map(); // перевод → тревога про него
for (const row of rows) for (const bark of duty.add([row])) barks.set(bark.row.id, bark);

test('на каждую цепочку пёс лает с первого же перевода', () => {
  const chains = cases.filter(item => item.kind === 'chain');
  assert.equal(chains.length, 5);
  for (const item of chains)
    for (const row of item.rows) assert.ok(barks.has(row.id), `дело ${item.number}: промолчал на ${row.id}`);
});

test('до банкомата остаётся больше часа', () => {
  const withCash = cases.filter(item => item.kind === 'chain' && item.rows.at(-1).channel === 'atm');
  assert.equal(withCash.length, 4);
  for (const { rows: trail } of withCash) assert.ok(trail.at(-1).time - trail[0].time >= 60 * MINUTE);
});

test('в спокойный перевод пёс почти не лает: за месяц зря только один раз', () => {
  assert.ok(barks.size <= 90, `лаял ${barks.size} раз`);
  const suspicious = new Set(cases.flatMap(item => item.rows.map(row => row.id)));
  // крупная покупка: что это магазин, видно только по следующим дням
  assert.deepEqual([...barks.keys()].filter(id => !suspicious.has(id)), ['T000357']);
});

test('зарплата только началась: пёс ждёт, а не лает', () => {
  const barksAt = (when, options) =>
    new Duty([...usualLife('Аня'), ...usualLife('Болат')]).add([pay(when, 'фирма', 'Вера', 400_000, options)]).length;
  assert.equal(barksAt('2026-11-10 11:00', { channel: 'web', age: 900 }), 0);
  assert.equal(barksAt('2026-11-10 11:00', { channel: 'mobile', age: 900 }), 1, 'с телефона зарплату не платят');
  assert.equal(barksAt('2026-11-10 11:00', { channel: 'web', age: 20 }), 1, 'новый счёт на фирму не похож');
  assert.equal(barksAt('2026-11-10 23:30', { channel: 'web', age: 900 }), 1, 'ночью зарплату не платят');
});

test('след: откуда пришли деньги и где они сейчас', () => {
  const { trail, next } = barks.get('T000744');
  assert.deepEqual(trail.map(row => row.id), ['T000743', 'T000744']);
  assert.equal(next.account, 'ACC0162');
  assert.equal(clock(next.time), '12:36');
  assert.equal(next.own, true);
});

test('у первого перевода срок берётся из прошлых цепочек, а в самом начале его нет', () => {
  assert.equal(barks.get('T000743').next.own, false);
  assert.equal(
    barks.get(cases.filter(item => item.kind === 'chain').sort((a, b) => a.start - b.start)[0].rows[0].id).next,
    null);
});

test('деньги ушли через банкомат: ждать больше нечего', () => {
  const { trail, next } = barks.get('T000750');
  assert.equal(trail.length, 5);
  assert.equal(next, null);
});

test('обычные ожидания предсказываем с ошибкой не больше 20 минут', () => {
  for (const item of cases.filter(({ kind }) => kind === 'chain')) for (let i = 1; i < item.rows.length - 1; i++) {
    const { time } = nextStep(trailTo(item.rows[i], rows.filter(row => row.time <= item.rows[i].time)));
    assert.ok(Math.abs(item.rows[i + 1].time - time) <= 20 * MINUTE);
  }
});

test('человек сказал «это свои»: дальше пёс молчит про этот след', () => {
  const start = rows.findIndex(row => row.id === 'T000743'), watch = new Duty(rows.slice(0, start));
  const [bark] = watch.add([rows[start]]);
  assert.equal(bark.item.kind, 'amount');
  watch.trust(rowsOf(bark)); // так же делает кнопка в окошке
  assert.deepEqual(
    rows.slice(start + 1)
      .filter(row => row.time < rows[start].time + 90 * MINUTE)
      .flatMap(row => watch.add([row]))
      .filter(({ trail }) => trail[0].id === 'T000743'),
    []);
});

test('порог: чем он выше, тем реже лай', () => {
  const strict = new Duty([], 86);
  assert.ok(rows.flatMap(row => strict.add([row])).length < barks.size);
});

test('те же строки второй раз не считаются новыми, а переводы приложения не меняются', () => {
  const past = usualLife('A');
  const fresh = pay('2026-11-20 12:00', 'A', 'B', 900_000);
  const before = JSON.stringify([past, fresh]);
  const watch = new Duty(past);
  assert.equal(watch.add([...past, fresh]).length, 1);
  assert.deepEqual(watch.add([...past, fresh]), []);
  assert.equal(JSON.stringify([past, fresh]), before);
});

test('показ: берём цепочку до банкомата, а прошлое пёс знает только до её начала', () => {
  const show = pickShow({ rows, cases });
  assert.equal(show.item.rows[0].id, 'T000743');
  assert.ok(
    show.past.every(row => row.time < show.from)
      && show.rows.every(row => row.time >= show.from && row.time <= show.to));
  assert.ok(show.rows.length > 5 && show.past.length + show.rows.length < rows.length);
});

test('показ идёт кадр за кадром и не теряет переводы, даже если окно подвисло', () => {
  const show = pickShow({ rows, cases }), came = [];
  let over = 0;
  const clock = new ShowClock(show, { onTime() {}, onRow: row => came.push(row.id), onEnd: () => { over++; } });
  for (let i = 0; i < 1000; i++) clock.step(5000);
  assert.equal(over, 1);
  assert.deepEqual(came, show.rows.map(row => row.id));
});

test('показ ждёт, пока пёс договорит, но не вечно: звук могли прервать', () => {
  const show = pickShow({ rows, cases }), came = [];
  const clock = new ShowClock(show, { onTime() {}, onRow: row => came.push(row.id), onEnd() {} });
  while (!came.length) clock.step(100);
  const talkFor = seconds => { for (let i = 0; i < seconds * 10; i++) clock.step(100, true); };
  const { now } = clock;
  talkFor(15);
  assert.equal(clock.now, now);
  clock.step(100); // договорил
  const later = clock.now;
  assert.ok(later > now);
  talkFor(30);
  assert.ok(clock.now > later);
});

test('показа нет, если в файле нет ни одного дела', () => {
  assert.equal(pickShow({ rows: [], cases: [] }), null);
});

test('вставленный текст: находим счета и операции, а незнакомый счёт честно называем', () => {
  const found = sniff('Проверь acc0162, перевод T000743 и ACC9999. Клиент Ерлан, 476 000 тг.', analyze(rows));
  assert.deepEqual(found.accounts, ['ACC0162']);
  assert.deepEqual(found.rows.map(row => row.id), ['T000743']);
  assert.deepEqual(found.strangers, ['ACC9999']);
});

test('номер счёта могут написать с пробелами или русскими буквами, а сумма за номер не сойдёт', () => {
  const file = analyze([
    pay('2026-11-10 12:00', 'KZ75125KZT1000000162', 'ACC0148', 5000),
    pay('2026-11-10 13:00', 'ACC0148', '476000', 5000),
  ]);
  assert.deepEqual(sniff('Счёт KZ75 125K ZT10 0000 0162, сумма 476 000 ₸', file).accounts, ['KZ75125KZT1000000162']);
  assert.deepEqual(sniff('асс0148', file).accounts, ['ACC0148']);
  assert.deepEqual(sniff('KZ75 125K ZT10 0000 9999', file), {
    accounts: [], rows: [], strangers: ['KZ75125KZT1000009999'],
  });
});

test('очередь тревог: знакомый след обновляется, а чужая тревога ждёт своей очереди', () => {
  const show = pickShow({ rows, cases }), duty = new Duty(show.past), alarms = new Alarms();
  const [first, second] = show.item.rows;
  alarms.add(duty.add(show.rows.filter(row => row.time <= first.time)));
  assert.equal(alarms.current.row.id, first.id);
  const stranger = { item: { rows: [{ id: 'чужой' }] }, trail: [] };
  alarms.add([stranger]);
  alarms.add(duty.add(show.rows.filter(row => row.time <= second.time)));
  assert.equal(alarms.current.row.id, second.id);
  assert.equal(alarms.waiting, 1);
  const closed = alarms.close();
  assert.equal(alarms.current, stranger);
  alarms.reopen(closed);
  assert.equal(alarms.current.row.id, second.id);
});

test('слова тревоги: каждый шаг цепочки пёс рассказывает по-новому, а у банкомата называет сумму', () => {
  const show = pickShow({ rows, cases }), duty = new Duty(show.past);
  const said = show.rows.flatMap(row => duty.add([row])).map(alarm =>
    alarmText(alarm).map(part => part.strong ?? part.wide ?? part).join('').replaceAll('\u00A0', ' '));
  assert.deepEqual(said, [
    'ACC0158 отправил 476 000 ₸. Раньше он таких сумм не отправлял. Если это обман, дальше их отправят около 12:16.',
    'Через 22 минуты 98% ушло дальше, на счёт ACC0162. Деньги не задержались.',
    '476 000 ₸ за 49 минут прошли через 2 счёта и идут дальше. Похоже на цепочку.',
    '476 000 ₸ за 62 минуты прошли через 3 счёта и идут дальше. Похоже на цепочку.',
    '405 600 ₸ ушли через банкомат. Весь путь занял 81 минуту, деньги прошли через 4 счёта.',
  ]);
});
