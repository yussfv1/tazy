// Дежурство: пёс видит переводы по одному и не знает будущего.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readTransactions } from '../src/core/csv.js';
import { analyze } from '../src/core/analyze.js';
import { nextStep, trailTo } from '../src/core/next.js';
import { MINUTE, clock } from '../src/core/words.js';
import { Duty } from '../src/dog/duty.js';
import { pay, usualLife } from './help.js';

const { rows } = readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8'));
const { cases } = analyze(rows);
const duty = new Duty(), barks = new Map(); // перевод → из-за чего пёс залаял в ту самую минуту
for (const row of rows) for (const bark of duty.add([row])) barks.set(row.id, bark);

test('на каждую цепочку пёс лает с первого же перевода', () => {
  const chains = cases.filter(item => item.kind === 'chain');
  assert.equal(chains.length, 5);
  for (const item of chains) for (const row of item.rows) assert.ok(barks.has(row.id), `дело ${item.number}: промолчал на ${row.id}`);
});

test('до банкомата остаётся больше часа', () => {
  const withCash = cases.filter(item => item.kind === 'chain' && item.rows.at(-1).channel === 'atm');
  assert.equal(withCash.length, 4);
  for (const { rows: trail } of withCash) assert.ok(trail.at(-1).time - trail[0].time >= 60 * MINUTE);
});

test('в спокойный перевод пёс не лает: за месяц не больше трёх раз в день', () => {
  assert.ok(barks.size <= 90, `лаял ${barks.size} раз`);
  const suspicious = new Set(cases.flatMap(item => item.rows.map(row => row.id)));
  assert.ok([...barks.keys()].filter(id => !suspicious.has(id)).length <= 5);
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
  assert.equal(barks.get(cases.filter(item => item.kind === 'chain').sort((a, b) => a.start - b.start)[0].rows[0].id).next, null);
});

test('деньги сняли в банкомате: ждать больше нечего', () => {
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
  watch.trust([bark.row.from, bark.row.to]);
  assert.deepEqual(rows.slice(start + 1).filter(row => row.time < rows[start].time + 90 * MINUTE).flatMap(row => watch.add([row])).filter(({ trail }) => trail[0].id === 'T000743'), []);
});

test('порог: чем он выше, тем реже лай', () => {
  const strict = new Duty([], 86);
  assert.ok(rows.flatMap(row => strict.add([row])).length < barks.size);
});

test('те же строки второй раз не считаются новыми, а переводы приложения не меняются', () => {
  const past = usualLife('A'), fresh = pay('2026-11-20 12:00', 'A', 'B', 900_000), before = JSON.stringify([past, fresh]);
  const watch = new Duty(past);
  assert.equal(watch.add([...past, fresh]).length, 1);
  assert.deepEqual(watch.add([...past, fresh]), []);
  assert.equal(JSON.stringify([past, fresh]), before);
});
