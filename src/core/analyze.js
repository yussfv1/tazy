// Главная функция «мозга»: из списка переводов делает оценки, причины и дела.
// Ничего не знает про экран, поэтому одинаково работает в браузере, в тестах и в tools/results.mjs.
import { buildLedger, total } from './ledger.js';
import { findAlibis } from './alibi.js';
import { Report } from './report.js';
import { SIGNS } from './signs/index.js';
import { combine, levelOf, topReasons, SUSPICIOUS } from './score.js';
import { calmReasons } from './calm.js';
import { describeCases } from './cases.js';
import { scoreAccounts } from './roles.js';
import { findGroups } from './groups.js';

/** @param {object[]} rows переводы из readTransactions(), по порядку времени */
export function analyze(rows) {
  const book = buildLedger(rows);
  const alibi = findAlibis(book);
  const report = new Report();
  for (const sign of SIGNS) sign.find(book, report, alibi);

  const met = new Set();
  for (const row of rows) {
    const pair = `${row.from}>${row.to}`;
    row.risk = judge(row, book, report.reasons.get(row.id) ?? [], alibi.get(row.id), met.has(pair));
    row.cases = [];
    met.add(pair);
  }

  const cases = describeCases(report.cases, book);
  scoreAccounts(book, cases);
  return { rows, accounts: book.accounts, cases, groups: findGroups(cases), summary: summarize(rows, book, cases) };
}

function judge(row, book, notes, alibi, met) {
  const score = combine(notes, Boolean(alibi));
  const reasons = alibi
    ? [{ sign: 'alibi', weight: 0, text: alibi.text }, ...topReasons(notes)].slice(0, 3)
    : notes.length ? topReasons(notes) : calmReasons(row, book, met);
  return { score, level: levelOf(score), reasons, alibi: alibi?.kind ?? null };
}

function summarize(rows, book, cases) {
  const accounts = [...book.accounts.values()];
  return {
    count: rows.length,
    accounts: accounts.length,
    amount: total(rows),
    from: rows[0]?.time ?? 0,
    to: rows.at(-1)?.time ?? 0,
    suspicious: rows.filter(row => row.risk.score >= SUSPICIOUS).length,
    riskyAccounts: accounts.filter(account => account.risk.score >= SUSPICIOUS).length,
    cases: cases.length,
  };
}
