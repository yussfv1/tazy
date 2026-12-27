// Дела: каждую найденную схему превращаем в понятную карточку с заголовком, историей и советом.
import { clock, day } from './words.js';
import { highest } from './ledger.js';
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
      ...item, ...card, accounts, score, now: moneyNow(rows, item.hub),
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
