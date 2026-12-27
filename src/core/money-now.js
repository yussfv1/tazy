// Где деньги сейчас: лежат на последнем счёте, ушли с него дальше или ушли через банкомат.
// Знаем только то, что есть в файле, поэтому и говорим «судя по файлу». Про наличные в файле ни слова: что их
// сняли, это наша догадка.
import { between, total } from './ledger.js';
import { dayAndClock, money } from './words.js';

const NOTHING = { text: '', left: 0, sum: null, note: '' };

/**
 * @returns {{ text: string, left: number, sum: number|null, note: string }}
 * text: одной фразой. sum и note: то же по частям, чтобы сумму показать крупно, а остальное рядом
 * left: сколько из этих денег ещё не ушло с последних счетов. С таких дел стоит начинать: деньги можно успеть вернуть
 */
export function moneyNow(rows, book) {
  const senders = new Set(rows.map(row => row.from)), last = rows.at(-1);
  const ring = last.to === rows[0].from; // деньги обошли круг и вернулись
  const stopped = id => (ring ? id === last.to : !senders.has(id)) && !book.get(id).shop;
  const ends = [...new Set(rows.map(row => row.to))].filter(stopped).map(id => {
    const came = rows.filter(row => row.to === id), cashed = came.filter(row => row.channel === 'atm');
    const sent = between(book.get(id).out, came[0].time - 1, Infinity).filter(row => !rows.includes(row));
    return { id, got: total(came), cashed: total(cashed), spent: total(cashed) + total(sent) };
  });
  if (!ends.length) return NOTHING;
  if (ends.length === 1 && ends[0].cashed === ends[0].got) return cash({ amount: ends[0].got, time: last.time });
  const left = ends.reduce((sum, { got, spent }) => sum + Math.max(0, got - spent), 0);
  return { ...(ends.length > 1 ? several(ends, left) : single(ends[0])), left, sum: left || null };
}

function cash({ amount, time }) {
  const guess = 'Скорее всего, их сняли наличными';
  return {
    text: `${money(amount)} ушли через банкомат ${dayAndClock(time)}. ${guess}.`,
    left: 0,
    sum: amount,
    note: `ушли через банкомат ${dayAndClock(time)}. ${guess}`,
  };
}

function single({ id, got, spent }) {
  if (!spent)
    return {
      text: `Судя по файлу, ${money(got)} ещё на счёте ${id}: после этого он ничего не отправлял.`,
      note: `ещё на счёте ${id}, судя по файлу`,
    };
  if (spent < got)
    return {
      text: `Судя по файлу, ${money(got - spent)} ещё на счёте ${id}. Остальное, ${money(spent)}, уже ушло.`,
      note: `ещё на счёте ${id}. Остальное, ${money(spent)}, уже ушло`,
    };
  return {
    text: `Со счёта ${id} деньги уже могли уйти: потом он отправил ${money(spent)}.`,
    note: `Со счёта ${id} деньги уже могли уйти`,
  };
}

function several(ends, left) {
  const spent = ends.reduce((sum, end) => sum + Math.min(end.got, end.spent), 0);
  const accounts = `${ends.length}${'\u00A0'}счетам`;
  return {
    text: `Разошлись по ${accounts}. ${left ? `Судя по файлу, там ещё ${money(left)}` : 'Оттуда они уже могли уйти дальше'}${left && spent ? `, а ${money(spent)} уже ушло` : ''}.`,
    note: left
      ? `ещё на ${ends.length}${'\u00A0'}счетах, судя по файлу`
      : `Разошлись по ${accounts} и уже могли уйти дальше`,
  };
}
