// Где деньги сейчас: лежат на последнем счёте, ушли с него дальше или их уже сняли.
// Знаем только то, что есть в файле, поэтому и говорим «судя по файлу».
import { between, total } from './ledger.js';
import { dayAndClock, money } from './words.js';

/**
 * @returns {{ text: string, left: number, sum: number|null, note: string }}
 * text: одной фразой. sum и note: то же по частям, чтобы сумму показать крупно, а остальное рядом
 * left: сколько из этих денег ещё не ушло с последних счетов. С таких дел стоит начинать: деньги можно успеть вернуть
 */
export function moneyNow(rows, book) {
  const senders = new Set(rows.map(row => row.from)), last = rows.at(-1);
  const ends = [...new Set(rows.map(row => row.to))].filter(id => !senders.has(id) && !book.get(id).shop).map(id => {
    const came = rows.filter(row => row.to === id);
    return { id, got: total(came), spent: total(between(book.get(id).out, came.at(-1).time, Infinity)) };
  });
  if (!ends.length) return { text: '', left: 0, sum: null, note: '' };
  if (last.channel === 'atm') {
    const note = `сняли в банкомате ${dayAndClock(last.time)}`;
    return { text: `${money(last.amount)} ${note}.`, left: 0, sum: last.amount, note };
  }
  const left = ends.reduce((sum, { got, spent }) => sum + Math.max(0, got - spent), 0);
  return { text: ends.length > 1 ? several(ends) : single(ends[0]), left, sum: left || null, note: ends.length > 1 ? `ещё на ${ends.length}${'\u00A0'}счетах, судя по файлу` : noteFor(ends[0]) };
}

function noteFor({ id, got, spent }) {
  if (!spent) return `ещё на счёте ${id}, судя по файлу`;
  return spent < got ? `ещё на счёте ${id}. Остальное, ${money(spent)}, уже ушло` : `Со счёта ${id} деньги уже могли уйти`;
}

function single({ id, got, spent }) {
  if (!spent) return `Судя по файлу, ${money(got)} ещё на счёте ${id}: после этого он ничего не отправлял.`;
  if (spent < got) return `На счёте ${id}. Из ${money(got)} с тех пор ушло ${money(spent)}.`;
  return `Со счёта ${id} деньги уже могли уйти: потом он отправил ${money(spent)}.`;
}

function several(ends) {
  const spent = ends.reduce((sum, end) => sum + Math.min(end.got, end.spent), 0);
  return `Разошлись по ${ends.length}${'\u00A0'}счетам. ${spent ? `Потом с них ушло ${money(spent)}` : 'После этого они ничего не отправляли'}.`;
}
