// Границы не подогнаны под файл организаторов: сдвинь любую, и пёс найдёт те же переводы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alarms, LIMITS, withLimit } from '../tools/limits.mjs';

const usual = alarms();

for (const limit of LIMITS) {
  test(`${limit[0]}: ${limit[3].join(' или ')}, а находки те же`, () => {
    assert.equal(usual.length, 102);
    for (const value of limit[3]) assert.deepEqual(withLimit(limit, value, alarms), usual);
    assert.deepEqual(alarms(), usual, 'прежняя граница не вернулась');
  });
}
