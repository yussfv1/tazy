// Границы не подогнаны под файл организаторов: сдвинь любую, и пёс найдёт те же переводы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { alarms, LIMITS, SHIFTS, withLimit, withWeights } from '../tools/limits.mjs';

const usual = alarms();

for (const limit of LIMITS) {
  test(`${limit[0]}: ${limit[3].join(' или ')}, а находки те же`, () => {
    assert.equal(usual.length, 102);
    for (const value of limit[3]) assert.deepEqual(withLimit(limit, value, alarms), usual);
    assert.deepEqual(alarms(), usual, 'прежняя граница не вернулась');
  });
}

test('веса тоже не подогнаны: сдвинь все сильные сразу, оценки другие, а находки те же', () => {
  const sum = () => analyze(readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8')).rows)
    .rows.reduce((all, row) => all + row.risk.score, 0);
  const before = sum();
  for (const shift of SHIFTS) {
    assert.ok(Math.sign(withWeights(shift, sum) - before) === Math.sign(shift), 'сдвиг ничего не поменял в оценках');
    assert.deepEqual(withWeights(shift, alarms), usual);
  }
  assert.equal(sum(), before, 'прежние веса не вернулись');
});
