import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { explainAccount, explainText } from '../src/core/explain.js';

const { accounts, rows, groups, cases } = analyze(readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8')).rows);
const all = [...accounts.values()];

test('каждый факт о риске опирается на настоящие операции этого счёта', () => {
  const known = new Set(rows);
  for (const account of all.filter(({ risk }) => risk.score >= 40)) {
    const { facts } = explainAccount(account);
    assert.ok(facts.length && facts.every(fact => fact.rows.length), account.id);
    for (const { rows: own } of facts) assert.ok(own.every(row => known.has(row) && (row.from === account.id || row.to === account.id)), account.id);
  }
});

test('в тексте нет ни одного номера, которого нет в файле', () => {
  const ids = new Set([...rows.map(row => row.id), ...accounts.keys()]);
  for (const account of all) for (const id of explainText(explainAccount(account)).match(/\b(T|ACC)\d+\b/g)) assert.ok(ids.has(id), `${account.id}: ${id}`);
});

test('это черновик, он никого не обвиняет и напоминает, кто решает', () => {
  for (const account of all) {
    const text = explainText(explainAccount(account));
    assert.match(text, /^Черновик\./);
    assert.match(text, /Решение принимает человек\.$/);
    assert.doesNotMatch(text, /преступник|мошенник|заблокир|виновен|undefined|NaN|null/i, account.id);
  }
});

test('к каждому рискованному счёту есть вопросы, а спокойного человека не беспокоим', () => {
  for (const account of all) assert.equal(explainAccount(account).questions.length > 0, account.risk.reasons.some(reason => reason.weight > 0), account.id);
});

test('возможному пострадавшему сочувствуем, а не допрашиваем', () => {
  const draft = explainAccount(accounts.get('ACC0158'));
  assert.match(draft.who, /мог сам пострадать/);
  assert.match(draft.questions.join(' '), /кто-нибудь звонил/);
});

test('группы: дела связаны через тех, кто двигал чужие деньги, а пострадавшие их не связывают', () => {
  assert.deepEqual(groups.map(group => group.shared.map(({ id }) => id)), [['ACC0090'], ['ACC0188']]);
  for (const group of groups) {
    assert.ok(group.cases.length > 1);
    for (const { id, cases: linked } of group.shared) assert.ok(linked.length > 1 && linked.every(item => item.suspects.has(id)));
  }
  const twice = cases.filter(item => item.accounts.includes('ACC0076')); // сначала у него ночная серия, потом он сам начало следа
  assert.ok(twice.length > 1 && !groups.some(group => twice.every(item => group.cases.includes(item))));
});
