import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { adviceFor, explainAccount, explainText } from '../src/core/explain.js';
import { pay, study, usualLife } from './help.js';

const { accounts, rows, groups, cases } = analyze(
  readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8')).rows);
const all = [...accounts.values()];

test('каждый факт о риске опирается на настоящие операции этого счёта', () => {
  const known = new Set(rows);
  for (const account of all.filter(({ risk }) => risk.score >= 40)) {
    const { facts } = explainAccount(account);
    assert.ok(facts.length && facts.every(fact => fact.rows.length), account.id);
    for (const { rows: own } of facts)
      assert.ok(own.every(row => known.has(row) && (row.from === account.id || row.to === account.id)), account.id);
  }
});

test('в тексте нет ни одного номера, которого нет в файле', () => {
  const ids = new Set([...rows.map(row => row.id), ...accounts.keys()]);
  for (const account of all)
    for (const id of explainText(explainAccount(account)).match(/\b(T|ACC)\d+\b/g))
      assert.ok(ids.has(id), `${account.id}: ${id}`);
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
  for (const account of all)
    assert.equal(explainAccount(account).questions.length > 0,
      account.risk.reasons.some(reason => reason.weight > 0),
      account.id);
});

test('возможному пострадавшему сочувствуем, а не допрашиваем', () => {
  const draft = explainAccount(accounts.get('ACC0158'));
  assert.match(draft.who, /мог сам пострадать/);
  assert.match(draft.questions.join(' '), /кто-нибудь звонил/);
});

test('если счёт могли взломать, спрашиваем об этом первым, а про остальное потом', () => {
  // ночью с него ушло пять переводов, а на следующий день он стал звеном кольца
  const { questions } = explainAccount(accounts.get('ACC0188'));
  assert.equal(questions[0].replaceAll('\u00A0', ' '), 'Ночью 23 ноября с вашего счёта ушло 502 300 ₸. Это были вы?');
  assert.match(questions.at(-1).replaceAll('\u00A0', ' '), /214 000 ₸ 24 ноября/);
});

test('группы: дела связаны через тех, кто двигал чужие деньги, а пострадавшие их не связывают', () => {
  assert.deepEqual(groups.map(group => group.shared.map(({ id }) => id)), [['ACC0090'], ['ACC0188'], ['ACC0208']]);
  for (const group of groups.slice(0, 2)) {
    assert.ok(group.cases.length > 1);
    for (const { id, cases: linked } of group.shared)
      assert.ok(linked.length > 1 && linked.every(item => item.suspects.has(id)));
  }
  // сначала у него ночная серия, потом он сам начало следа
  const twice = cases.filter(item => item.accounts.includes('ACC0076'));
  assert.ok(twice.length > 1 && !groups.some(group => twice.every(item => group.cases.includes(item))));
});

test('группа по деньгам: счёт получил сумму в одном деле и почти всю отправил в другом', () => {
  const { story, cases: linked } = groups.find(({ shared }) => shared[0].id === 'ACC0208');
  assert.equal(linked.length, 2);
  assert.match(story.replaceAll('\u00A0', ' '), /получил 284 000 ₸, а через 6 дней отправил дальше 279 000 ₸/);
});

test('в названии группы не больше трёх счетов, даже если общих десятки', () => {
  // Пять счетов по очереди дробят суммы друг другу, поэтому каждый попадает в два дела
  const ring = ['A', 'B', 'C', 'D', 'E'].flatMap((from, i, all) => ['10:00', '10:40', '11:30', '12:10'].map(time =>
    pay(`2026-11-${10 + i} ${time}`, from, all[(i + 1) % all.length], 49_900)));
  const { groups: [group] } = study(ring);
  assert.equal(group.shared.length, 5);
  assert.match(group.title, / и ещё 2$/);
});

test('совет: рискованному счёту есть что сказать, а спокойному нет', () => {
  assert.match(adviceFor(accounts.get('ACC0158')), /^Этот человек мог сам пострадать/);
  assert.match(adviceFor(accounts.get('ACC0160')), /^Позвоните владельцу и спросите: «Вам пришло/);
  assert.equal(adviceFor(accounts.get('ACC0145')), null);
  const calm = usualLife('Z');
  assert.equal(adviceFor(study(calm).accounts.get('Z')), null);
});
