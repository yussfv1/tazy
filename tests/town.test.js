// Новые данные: города, которых пёс не видел. Если правка сделала его хуже, тест это заметит.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { answersCsv, resultsCsv, transfersCsv } from '../src/core/results.js';
import { readAnswers } from '../src/fox/answers.js';
import { compare } from '../src/fox/check.js';
import { Town } from '../src/fox/town.js';
import { checkTowns } from '../tools/check.mjs';

test('на новых городах находит больше 97% и почти не лает зря', () => {
  const result = checkTowns(25, { firstSeed: 9000 });
  assert.ok(result.recall > 0.97, `нашёл ${result.recall}`);
  assert.ok(result.precision > 0.95, `точность тревог ${result.precision}`);
});

test('осторожных мошенников, которые знают его границы, находит больше чем в 87% случаев', () => {
  const result = checkTowns(25, { firstSeed: 9000, hard: true });
  assert.ok(result.recall > 0.87, `нашёл ${result.recall}`);
  assert.ok(result.precision > 0.95, `точность тревог ${result.precision}`);
});

test('город можно скачать, открыть как обычный файл и сверить с ответами', () => {
  const town = new Town(77), { rows, problemCount } = readTransactions(transfersCsv(town.rows));
  assert.equal(rows.length, town.rows.length);
  assert.equal(problemCount, 0);
  analyze(rows);
  const { truth, known, error } = readAnswers(answersCsv(town.rows, town.truth));
  assert.equal(error, null);
  assert.equal(known.size, rows.length);
  const result = compare(rows, truth);
  assert.equal(result.hidden, town.truth.size);
  assert.equal(result.found + result.missed.length, result.hidden);
});

test('ответы читает и как 0 и 1, и как оценки от 0 до 100', () => {
  assert.deepEqual([...readAnswers('transaction_id,label\nT1,1\nT2,0\nT3,1').truth.keys()], ['T1', 'T3']);
  assert.deepEqual([...readAnswers('transaction_id;is_fraud\nT1;false\nT2;true').truth.keys()], ['T2']);
  assert.deepEqual([...readAnswers('transaction_id,risk_score\nT1,82\nT2,69\nT3,70').truth.keys()], ['T1', 'T3']);
  assert.match(readAnswers('id,label\n1,1').error, /transaction_id/);
  const rows = new Town(78).rows;
  analyze(rows);
  const self = compare(rows, readAnswers(resultsCsv(rows)).truth);
  assert.deepEqual([self.missed.length, self.extra.length], [0, 0], 'сам с собой пёс согласен');
});
