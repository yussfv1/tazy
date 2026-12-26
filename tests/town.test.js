// Новые данные: города, которых пёс не видел. Если правка сделала его хуже, тест это заметит.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTowns } from '../tools/check.mjs';

test('на новых городах находит больше 97% и почти не лает зря', () => {
  const result = checkTowns(25, { firstSeed: 9000 });
  assert.ok(result.recall > 0.97, `нашёл ${result.recall}`);
  assert.ok(result.precision > 0.95, `точность тревог ${result.precision}`);
});

test('осторожных мошенников находит больше чем в 93% случаев', () => {
  const result = checkTowns(25, { firstSeed: 9000, hard: true });
  assert.ok(result.recall > 0.93, `нашёл ${result.recall}`);
});
