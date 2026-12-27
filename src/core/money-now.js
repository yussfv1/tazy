// Где деньги сейчас: лежат на последнем счёте, ушли с него дальше или ушли через банкомат.
// Знаем только то, что есть в файле, поэтому и говорим «судя по файлу». Про наличные в файле ни слова: что их сняли, это наша догадка.
import { between, total } from './ledger.js';
import { dayAndClock, money } from './words.js';

/**
 * @returns {{ text: string, left: number }}
 * left: сколько из этих денег ещё не ушло с последних счетов. С таких дел стоит начинать: деньги можно успеть вернуть
 */
export function moneyNow(rows, book) {
  const senders = new Set(rows.map(row => row.from)), last = rows.at(-1);
  const ends = [...new Set(rows.map(row => row.to))].filter(id => !senders.has(id) && !book.get(id).shop).map(id => {
    const came = rows.filter(row => row.to === id);
    return { id, got: total(came), spent: total(between(book.get(id).out, came.at(-1).time, Infinity)) };
  });
  if (!ends.length) return { text: '', left: 0 };
  if (last.channel === 'atm') return { text: `${money(last.amount)} ушли через банкомат ${dayAndClock(last.time)}. Скорее всего, их сняли наличными.`, left: 0 };
  const left = ends.reduce((sum, { got, spent }) => sum + Math.max(0, got - spent), 0);
  return { text: ends.length > 1 ? several(ends) : single(ends[0]), left };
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
