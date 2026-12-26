// Каждый признак на маленьком понятном примере: что пёс должен заметить и на что лаять нельзя.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pay, study, usualLife } from './help.js';

const alarm = rows => rows.every(row => row.risk.score >= 70);

test('цепочка: деньги прошли через три счёта за час', () => {
  const path = [
    pay('2026-11-10 12:00', 'A', 'B', 400_000),
    pay('2026-11-10 12:20', 'B', 'C', 390_000),
    pay('2026-11-10 12:50', 'C', 'D', 380_000, { channel: 'atm' }),
  ];
  const { kinds, accounts } = study([...usualLife('A'), ...path]);
  assert.deepEqual(kinds, ['chain']);
  assert.ok(alarm(path));
  assert.equal(accounts.get('B').role, 'посредник');
  assert.ok(accounts.get('A').risk.score < 70, 'первый в цепочке мог сам пострадать, высокий риск ему не ставим');
});

test('деньги полежали два дня: это уже не цепочка', () => {
  const rows = [pay('2026-11-10 12:00', 'A', 'B', 90_000), pay('2026-11-12 12:20', 'B', 'C', 88_000), pay('2026-11-14 12:50', 'C', 'D', 86_000)];
  assert.deepEqual(study(rows).kinds, []);
});

test('ромб: сумму разделили и снова собрали', () => {
  const path = [
    pay('2026-11-10 12:00', 'A', 'B', 900_000),
    pay('2026-11-10 12:10', 'B', 'C1', 440_000), pay('2026-11-10 12:12', 'B', 'C2', 430_000),
    pay('2026-11-10 12:30', 'C1', 'D', 430_000), pay('2026-11-10 12:35', 'C2', 'D', 420_000),
  ];
  const { kinds } = study([...usualLife('A'), ...path]);
  assert.deepEqual(kinds, ['diamond']);
  assert.ok(alarm(path));
});

test('кольцо: деньги вернулись к началу', () => {
  const path = [pay('2026-11-10 10:00', 'A', 'B', 200_000), pay('2026-11-10 15:00', 'B', 'C', 198_000), pay('2026-11-11 09:00', 'C', 'A', 196_000)];
  assert.deepEqual(study(path).kinds, ['ring']);
  assert.ok(alarm(path));
});

test('дробление: четыре раза чуть меньше пятидесяти тысяч', () => {
  const path = ['10:00', '10:40', '11:30', '12:10'].map(time => pay(`2026-11-10 ${time}`, 'A', 'B', 49_900));
  assert.deepEqual(study(path).kinds, ['split']);
  assert.ok(alarm(path));
});

test('сборщик: семь человек прислали, и всё ушло дальше', () => {
  const income = [1, 2, 3, 4, 5, 6, 7].map(i => pay(`2026-11-10 1${i}:00`, `P${i}`, 'H', 20_000 + i * 1500));
  const path = [...income, pay('2026-11-10 19:00', 'H', 'Z', 170_000)];
  const { kinds, accounts } = study(path);
  assert.deepEqual(kinds, ['collector']);
  assert.ok(alarm(path));
  assert.equal(accounts.get('P1').risk.level.id, 'medium', 'тот, кто прислал деньги сборщику, скорее сам пострадал');
});

test('сбор на подарок: суммы одинаковые, деньги остались', () => {
  const income = [1, 2, 3, 4, 5, 6, 7].map(i => pay(`2026-11-10 1${i}:00`, `P${i}`, 'H', 5000));
  const { kinds } = study(income);
  assert.deepEqual(kinds, []);
  assert.ok(income.every(row => row.risk.score < 40 && row.risk.alibi === 'gift'));
});

test('ночная серия: ночью пять переводов разным людям', () => {
  const path = [1, 2, 3, 4, 5].map(i => pay(`2026-11-10 03:0${i}`, 'A', `N${i}`, 30_000));
  assert.deepEqual(study(path).kinds, ['night']);
  assert.ok(alarm(path));
});

test('один перевод ночью: просто не спится', () => {
  const row = pay('2026-11-10 03:05', 'A', 'B', 6000);
  study([...usualLife('A'), row]);
  assert.ok(row.risk.score < 40);
});

test('телепорт: Актобе и Алматы за двадцать минут', () => {
  const before = pay('2026-11-10 12:00', 'A', 'M', 4000), after = pay('2026-11-10 12:20', 'A', 'M', 9000, { city: 'Алматы' });
  const { kinds } = study([...usualLife('A', 4000), before, after]);
  assert.deepEqual(kinds, ['teleport']);
  assert.ok(after.risk.score >= 70 && before.risk.score < 70);
});

test('на следующий день в Алматы можно и долететь', () => {
  const rows = [...usualLife('A', 4000), pay('2026-11-10 12:00', 'A', 'M', 4000), pay('2026-11-11 12:20', 'A', 'M', 4500, { city: 'Алматы' })];
  assert.deepEqual(study(rows).kinds, []);
});

test('скачок: в сорок раз больше обычного', () => {
  const row = pay('2026-11-10 12:00', 'A', 'B', 200_000);
  assert.deepEqual(study([...usualLife('A'), row]).kinds, ['amount']);
  assert.ok(row.risk.score >= 70);
});

test('крупная покупка в магазине: тревоги нет', () => {
  const customers = Array.from({ length: 20 }, (_, i) => pay(`2026-11-${String(2 + i % 10).padStart(2, '0')} 13:${10 + i}`, `K${i}`, 'SHOP', 7000 + i * 100));
  const row = pay('2026-11-10 12:00', 'A', 'SHOP', 200_000);
  assert.deepEqual(study([...customers, ...usualLife('A'), row]).kinds, []);
  assert.ok(row.risk.score < 40 && row.risk.alibi === 'purchase');
});

test('зарплата: одна фирма днём платит двадцати людям', () => {
  const salary = Array.from({ length: 20 }, (_, i) => pay(`2026-11-10 10:${10 + i}`, 'FIRM', `W${i}`, 200_000 + i * 5000, { age: 1500 }));
  assert.deepEqual(study(salary).kinds, []);
  assert.ok(salary.every(row => row.risk.score < 40 && row.risk.alibi === 'salary'));
});

test('город, новый счёт и банкомат сами по себе высокий риск не дают', () => {
  const row = pay('2026-11-10 12:00', 'NEW', 'B', 120_000, { age: 3, channel: 'atm', city: 'Атырау' });
  study([row]);
  assert.ok(row.risk.score < 70, `вышло ${row.risk.score}`);
});

test('перевод самому себе не делает ни кольца, ни цепочки, ни дробления', () => {
  const ring = [pay('2026-11-10 10:00', 'A', 'B', 100_000), pay('2026-11-10 10:20', 'B', 'B', 99_000), pay('2026-11-10 10:40', 'B', 'A', 98_000)];
  assert.ok(!study(ring).kinds.includes('ring'));
  const split = ['10:00', '10:40', '11:30'].map(time => pay(`2026-11-10 ${time}`, 'A', 'A', 49_900));
  assert.deepEqual(study(split).kinds, []);
  assert.ok(split.every(row => row.risk.score < 40 && row.risk.alibi === 'self'));
});

test('города понимает на казахском и латиницей, а незнакомые не путает', () => {
  const trip = (from, to) => study([...usualLife('A', 4000), pay('2026-11-10 12:00', 'A', 'M', 4000, { city: from }), pay('2026-11-10 12:20', 'A', 'M', 4000, { city: to })]).kinds;
  assert.deepEqual(trip('Ақтөбе', 'Қарағанды'), ['teleport']);
  assert.deepEqual(trip('Aktobe', 'г. Алматы'), ['teleport']);
  assert.deepEqual(trip('Ақтөбе', 'Актобе'), []);
  assert.deepEqual(trip('constructor', 'Алматы'), []);
});

test('счёт, на который за два дня пришло 20 000 платежей, не вешает разбор', () => {
  const minute = Date.parse('2026-11-10T08:00:00Z'), row = (i, from, to, amount) => ({ id: `B${i}`, time: minute + i * 8000, from, to, amount, channel: 'mobile', city: 'Актобе', age: 900 });
  const income = Array.from({ length: 20_000 }, (_, i) => row(i, `P${i % 9000}`, 'BANK', 3000 + i % 7000));
  const both = Array.from({ length: 20_000 }, (_, i) => (i % 2 ? row(i, `P${i % 9000}`, 'BANK', 100_000) : row(i, 'BANK', `Q${i % 7000}`, 99_000)));
  for (const rows of [[...income, row(20_000, 'BANK', 'Z', 5000)], both]) {
    const began = performance.now();
    study(rows);
    const spent = performance.now() - began;
    assert.ok(spent < 1500, `разбор занял ${Math.round(spent)} мс`);
  }
});
