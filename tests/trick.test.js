// «Обмани пса»: схему придумал человек, пёс ищет её в городе, которого не видел.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, HOUR, MINUTE } from '../src/core/words.js';
import { chase, hide } from '../src/fox/plan.js';

const plan = { sum: 900_000, parts: 1, middlemen: 3, wait: 30 * MINUTE, fee: 0.05, end: 'atm', fresh: true };
const TOWNS = [11, 222, 3333, 44444];
const each = (changes, check) => TOWNS.forEach(seed => check(chase({ ...plan, ...changes }, seed), seed));

test('схема прячется в городе целиком: столько частей и посредников, сколько просили', () => {
  const { town, got, ends } = hide({ ...plan, parts: 4, middlemen: 2, fee: 0.1 }, 7), own = town.rows.filter(row => town.truth.has(row.id));
  assert.equal(own.length, 4 * 3, 'у каждой части два посредника и последний счёт');
  assert.equal(new Set(own.slice(0, 1).map(row => row.from)).size, 1);
  assert.equal(got, own.filter(row => ends.has(row.id)).reduce((sum, row) => sum + row.amount, 0));
  assert.ok(Math.abs(got - 900_000 * 0.9 * 0.9) < 1000, 'каждый посредник оставил себе десятую часть');
  assert.ok(own.every(row => row.from !== row.to));
  assert.ok(town.rows.every((row, i) => !i || row.time >= town.rows[i - 1].time), 'переводы стоят по времени');
});

test('быструю цепочку пёс ловит, пока деньги ещё в пути', () => each({}, ({ bark, own, rest, got }) => {
  assert.ok(bark && bark.step < own.length - 1, 'залаял раньше последнего перевода');
  assert.equal(rest, got, 'до мошенника ещё ничего не дошло');
  assert.ok(bark.score >= 70 && bark.why);
}));

test('крупную сумму не спрячешь, даже если ждать на каждом счёте сутки', () => each({ wait: DAY, middlemen: 4 }, ({ bark }) => assert.ok(bark)));

test('сумму разделили на десять частей и ждут по суткам: выдаёт веер', () => each({ parts: 10, wait: DAY }, ({ bark, rest }) => {
  assert.ok(bark.step <= 9 && rest > 0);
  assert.match(bark.why, /сразу \d+.человек/);
}));

const QUIET = { sum: 100_000, parts: 5, wait: DAY, fresh: false };
test('обмануть пса можно: мало взять, мелко разделить и долго ждать', () => each(QUIET, ({ bark, late, top, own }) => {
  assert.equal(bark, null);
  assert.equal(late, false);
  assert.ok(top.risk.score < 70);
  assert.ok(own.at(-1).time - own[0].time > 2 * DAY, 'на это ушло больше двух дней');
}));

test('пёс видит только то, что уже случилось: перевод из будущего его не выдаёт', () => {
  const { bark, own } = chase({ ...plan, wait: 6 * HOUR }, 5);
  assert.equal(bark.row, own[bark.step]);
});
