// Дела: каждую найденную схему превращаем в понятную карточку с заголовком, историей и советом.
import { clock, day } from './words.js';
import { groupBy, highest, total } from './ledger.js';
import { moneyTracker } from './money-now.js';
import { CROWD } from './stories-crowd.js';
import { TRAIL } from './stories.js';

/** Вид дела → функция, которая пишет его заголовок, историю и совет. */
const STORIES = { ...TRAIL, ...CROWD };

export function describeCases(found, book) {
  const moneyNow = moneyTracker(found, book);
  const cases = found.map(item => {
    const { rows } = item, accounts = [...new Set(rows.flatMap(row => [row.from, row.to]))];
    const card = STORIES[item.kind](item, rows, book), score = highest(rows, row => row.risk.score);
    return {
      ...item, ...card, accounts, score, now: moneyNow(rows, item),
      name: `${card.title}, ${day(rows[0].time)}`,
      // самый подозрительный перевод: его причины объясняют оценку дела
      top: rows.find(row => row.risk.score === score),
      start: rows[0].time, end: rows.at(-1).time,
      amount: card.amount ?? highest(rows, row => row.amount),
      when: `${day(rows[0].time)}, ${clock(rows[0].time)}`,
    };
  });
  // риск одинаковый: выше то дело, где больше счетов
  cases.sort((a, b) => b.score - a.score || b.accounts.length - a.accounts.length || b.amount - a.amount);
  cases.forEach((item, i) => { item.number = i + 1; for (const row of item.rows) (row.cases ??= []).push(item); });
  return cases;
}

/**
 * Сколько денег в этих переводах. По цепочке идут одни и те же деньги: сложи каждый шаг, и 476 000 ₸ превратятся
 * в два миллиона. Поэтому с одного дела берём не больше его суммы.
 */
export function moneyIn(rows) {
  const byCase = groupBy(rows, row => row.cases?.[0] ?? row); // перевод без дела считаем сам по себе
  return [...byCase].reduce((sum, [{ amount }, own]) => sum + Math.min(amount, total(own)), 0);
}
