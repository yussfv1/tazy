// Файл организаторов целиком: обязательные требования условия.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readTransactions } from '../src/core/csv.js';
import { analyze } from '../src/core/analyze.js';
import { resultsCsv } from '../src/core/results.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8').replace(/\r/g, '');
const { rows, error, problems } = readTransactions(read('data/transactions.csv'));
const { accounts, cases } = analyze(rows);

test('файл читается целиком', () => {
  assert.equal(error, null);
  assert.equal(rows.length, 1000);
  assert.deepEqual(problems, []);
});

test('results.csv такой же, как на экране', () => {
  assert.equal(read('results.csv'), resultsCsv(rows), 'запустите npm run results');
});

test('results.csv: две колонки и все 1000 операций', () => {
  const [head, ...lines] = read('results.csv').trim().split('\n');
  assert.equal(head, 'transaction_id,risk_score');
  assert.equal(lines.length, 1000);
  assert.equal(new Set(lines.map(line => line.split(',')[0])).size, 1000);
  for (const line of lines) assert.match(line, /^T\d{6},(100|\d{1,2})$/);
});

test('у каждой операции и у каждого счёта есть оценка и от одной до трёх причин', () => {
  for (const { risk } of [...rows, ...accounts.values()]) {
    assert.ok(Number.isInteger(risk.score) && risk.score >= 0 && risk.score <= 100);
    assert.ok(risk.reasons.length >= 1 && risk.reasons.length <= 3);
    for (const reason of risk.reasons)
      assert.ok(reason.text.length > 10 && !/undefined|NaN|null/.test(reason.text), reason.text);
  }
});

test('уровни стоят на границах 40 и 70', () => {
  for (const { risk } of rows)
    assert.equal(risk.level.id, risk.score >= 70 ? 'high' : risk.score >= 40 ? 'medium' : 'low');
});

test('главный пример найден: цепочка 24 ноября до банкомата', () => {
  const chain = cases.find(item => item.rows.some(row => row.id === 'T000743'));
  assert.equal(chain.kind, 'chain');
  assert.deepEqual(chain.rows.map(row => row.from), ['ACC0158', 'ACC0148', 'ACC0162', 'ACC0218', 'ACC0012']);
  assert.equal(chain.rows.at(-1).channel, 'atm');
});
