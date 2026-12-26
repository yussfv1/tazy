// Где деньги сейчас: лежат на последнем счёте, ушли с него дальше или их уже сняли.
// Знаем только то, что есть в файле, поэтому и говорим «судя по файлу».
import { between, total } from './ledger.js';
import { dayAndClock, money } from './words.js';

/**
 * @returns {{ text: string, left: Map<string, number>, cash: number }}
 * left: на каком счёте сколько из этих денег ещё не тронули; cash: сколько сняли в банкомате
 */
export function moneyNow(rows, book) {
  const senders = new Set(rows.map(row => row.from)), last = rows.at(-1), left = new Map();
  const ends = [...new Set(rows.map(row => row.to))].filter(id => !senders.has(id) && !book.get(id).shop).map(id => {
    const came = rows.filter(row => row.to === id), got = total(came), spent = total(between(book.get(id).out, came.at(-1).time, Infinity));
    return { id, got, spent };
  });
  if (!ends.length) return { text: '', left, cash: 0 };
  if (last.channel === 'atm') return { text: `${money(last.amount)} сняли в банкомате ${dayAndClock(last.time)}.`, left, cash: last.amount };

  for (const { id, got, spent } of ends) left.set(id, Math.max(0, got - spent));
  return { text: ends.length > 1 ? several(ends) : single(ends[0]), left, cash: 0 };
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
