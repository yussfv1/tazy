// Сотни крошечных случайных файлов: переводы самому себе, повторы, одна минута на всё. Ни разбор, ни карточки,
// ни отчёт, ни пост не должны падать и писать «undefined». Файлы каждый раз одни и те же, поэтому ошибку
// легко повторить.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.js';
import { askAbout, checkAnswer } from '../src/core/ask-ai.js';
import { explainAccount, explainText } from '../src/core/explain.js';
import { total } from '../src/core/ledger.js';
import { Duty } from '../src/dog/duty.js';
import { alarmText } from '../src/dog/talk.js';
import { accountGraph, caseGraph } from '../src/graph/picture.js';
import { buildReport } from '../src/report/content.js';

const FILES = 600, MINUTE = 60_000, START = Date.UTC(2026, 10, 1, 9);
const STRANGE = /undefined|NaN|Infinity|\[object/;

function dice(seed) {
  let state = seed;
  const next = () => { state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296; return state / 4_294_967_296; };
  return { next, pick: list => list[Math.floor(next() * list.length)] };
}

function smallFile(seed) {
  const { next, pick } = dice(seed);
  const names = [...'ABCDEFGHIJ'].slice(0, 2 + Math.floor(next() * 9));
  const hub = pick(names);
  const pause = pick([1, 3, 20, 120, 1440]);
  const sums = pick([
    [10_000, 30_000, 100_000], [49_900, 95_000], [100_000, 97_000, 95_000, 48_000], [1_000, 5_000, 40_000],
  ]);
  const rows = [];
  let time = START + Math.floor(next() * 1440) * MINUTE;
  for (let i = 1 + Math.floor(next() * 25); i >= 0; i--) {
    time += Math.floor(next() * pause) * MINUTE;
    const last = rows.at(-1);
    const from = last && next() < 0.4 ? last.to : pick(names);
    const to = next() < 0.3 ? hub : pick(names);
    const amount = last && next() < 0.3 ? Math.round(last.amount * (0.88 + next() * 0.12)) : pick(sums);
    rows.push({
      id: `T${rows.length + 1}`, time, from, to, amount, channel: pick(['mobile', 'mobile', 'web', 'atm', 'card']),
      city: pick(['Алматы', 'Алматы', 'Актобе']), age: pick([5, 400, null]),
    });
  }
  return rows;
}

function readEverything(rows) {
  const result = analyze(structuredClone(rows)), texts = [], duty = new Duty();
  for (const item of result.cases) {
    texts.push(item.title, item.story, item.ask, item.now.text);
    assert.ok(item.amount <= total(item.rows), 'сумма дела больше его переводов');
    caseGraph(result, item, true);
  }
  for (const account of result.accounts.values()) {
    texts.push(explainText(explainAccount(account)));
    const question = askAbout(account);
    assert.deepEqual(checkAnswer(question.data, question).wrong, [], 'пёс не узнал собственные числа');
    accountGraph(result, account.id, { steps: 2 });
  }
  for (const row of result.rows) {
    texts.push(...row.risk.reasons.map(({ text }) => text));
    assert.equal(row.risk.score >= 70 && !row.cases.length, false, 'высокий риск без дела');
  }
  const marked = new Set([...result.cases.map(({ number }) => `case:${number}`), ...rows.map(({ id }) => `row:${id}`)]);
  buildReport({ result, marked, file: 'случайный.csv' });
  for (const row of rows) for (const alarm of duty.add([row]))
    texts.push(alarmText(alarm).map(part => part.strong ?? part.wide ?? part).join(''));
  return texts;
}

test('случайные файлы не роняют пса и не ломают его тексты', () => {
  for (let seed = 1; seed <= FILES; seed++) {
    const rows = smallFile(seed);
    let texts;
    try { texts = readEverything(rows); } catch (error) {
      throw new Error(`файл №${seed}: ${error.message}`, { cause: error });
    }
    const strange = texts.find(text => STRANGE.test(text));
    assert.equal(strange, undefined, `файл №${seed}`);
  }
});
