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
export function moneyNow(all, book) {
  const rows = all.filter(row => row.from !== row.to); // перевод самому себе деньги никуда не двигает
  if (!rows.length) return NOTHING;
  const senders = new Set(rows.map(row => row.from)), last = rows.at(-1);
  const ring = last.to === rows[0].from; // деньги обошли круг и вернулись
  const stopped = id => (ring ? id === last.to : !senders.has(id)) && !book.get(id).shop;
  const ends = [...new Set(rows.map(row => row.to))].filter(stopped).map(id => restOn(book.get(id), rows));
  if (!ends.length) return NOTHING;
  if (ends.length === 1 && ends[0].cashed === ends[0].got) return cash({ amount: ends[0].got, time: last.time });
  const left = total(ends.map(end => ({ amount: end.left })));
  return { ...(ends.length > 1 ? several(ends, left) : single(ends[0])), left, sum: left || null };
}

/**
 * Идём по времени: деньги из дела приходят, а всё, что счёт отправил потом, считаем ушедшим из них.
 * То, что счёт потратил раньше, к этим деньгам не относится.
 */
function restOn({ id, out }, rows) {
  const came = rows.filter(row => row.to === id && row.from !== id);
  const cashed = total(came.filter(row => row.channel === 'atm'));
  // себе не в счёт
  const sent = between(out, came[0].time - 1, Infinity).filter(row => row.to !== id && !rows.includes(row));
  let left = 0;
  // в одну и ту же минуту сначала приход
  for (const row of [...came, ...sent].sort((a, b) => a.time - b.time || (b.to === id) - (a.to === id))) {
    if (row.to !== id) left = Math.max(0, left - row.amount);
    else if (row.channel !== 'atm') left += row.amount;
  }
  return { id, got: total(came), cashed, left, spent: total(came) - left, sent: cashed + total(sent) };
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

function single({ id, got, left, spent, sent }) {
  if (!spent)
    return {
      text: `Судя по файлу, ${money(got)} ещё на счёте ${id}: после этого он ничего не отправлял.`,
      note: `ещё на счёте ${id}, судя по файлу`,
    };
  if (left)
    return {
      text: `Судя по файлу, ${money(left)} ещё на счёте ${id}. Остальное, ${money(spent)}, уже ушло.`,
      note: `ещё на счёте ${id}. Остальное, ${money(spent)}, уже ушло`,
    };
  return {
    text: `Со счёта ${id} деньги уже могли уйти: потом он отправил ${money(sent)}.`,
    note: `Со счёта ${id} деньги уже могли уйти`,
  };
}

function several(ends, left) {
  const spent = total(ends.map(end => ({ amount: end.spent })));
  const accounts = `${ends.length}${'\u00A0'}счетам`;
  return {
    text: `Разошлись по ${accounts}. ${left ? `Судя по файлу, там ещё ${money(left)}` : 'Оттуда они уже могли уйти дальше'}${left && spent ? `, а ${money(spent)} уже ушло` : ''}.`,
    note: left
      ? `ещё на ${ends.length}${'\u00A0'}счетах, судя по файлу`
      : `Разошлись по ${accounts} и уже могли уйти дальше`,
  };
}
