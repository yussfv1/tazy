// Где деньги сейчас: лежат на последнем счёте, ушли с него дальше или ушли через банкомат.
// Знаем только то, что есть в файле, поэтому и говорим «судя по файлу». Про наличные в файле ни слова: что их
// сняли, это наша догадка.
import { between, total } from './ledger.js';
import { dayAndClock, money } from './words.js';

const NOTHING = { text: '', left: 0, sum: null, note: '' };

/**
 * Деньги всех дел считаем вместе: один и тот же расход нельзя вычесть из двух поступлений сразу.
 * @returns функция: переводы дела и само дело → {{ text: string, left: number, sum: number|null,
 * note: string }}
 * text: одной фразой. sum и note: то же по частям, чтобы сумму показать крупно, а остальное рядом
 * left: сколько из этих денег ещё не ушло с последних счетов. С таких дел стоит начинать: деньги можно успеть вернуть
 */
export function moneyTracker(cases, book) {
  const hot = new Set(cases.flatMap(({ rows }) => rows)), known = new Map();
  const restOf = id => {
    if (!known.has(id)) known.set(id, leftovers(book.get(id), hot));
    return known.get(id);
  };
  return (rows, item) => moneyNow(item.away ?? rows, item, book, hot, restOf); // в «Телепорте» первый платёж свой, его не ищем
}

function moneyNow(all, { hub, winners, way }, book, hot, restOf) {
  const rows = all.filter(row => row.from !== row.to); // перевод самому себе деньги никуда не двигает
  if (!rows.length) return NOTHING;
  const senders = new Set(rows.map(row => row.from)), last = rows.at(-1);
  const ring = !winners && last.to === rows[0].from; // деньги обошли круг и вернулись
  const stopped = id => (ring ? id === last.to : !senders.has(id)) && !book.get(id).shop;
  const places = new Set(rows.map(row => row.to)), found = winners ?? [...places].filter(stopped);
  // платили только те, кому потом вернули: след замкнулся, а деньги лежат у того, кто их собирал
  const ends = (found.length || !places.has(hub) ? found : [hub]).map(id => {
    const account = book.get(id);
    return restOn(account, rows, ring ? leftovers(account, hot, new Set(rows)) : restOf(id));
  });
  if (!ends.length) return NOTHING;
  if (ends.length === 1 && ends[0].cashed === ends[0].got)
    return cash({ amount: ends[0].got, time: rows.findLast(row => row.to === ends[0].id).time });
  const left = total(ends.map(end => ({ amount: end.left })));
  const said = ends.length > 1 ? several(ends, left) : single(ends[0]);
  const more = left ? extra(rows, way === 'probe' ? rows[0].to : hub, ends) : ''; // с чужих счетов деньги собирают на один
  return { text: said.text + (more && ` ${more}.`), note: said.note + (more && `. ${more}`), left, sum: left || null };
}

/**
 * Счёт собрал одну сумму, а дальше отправил чуть больше: добавил и свои деньги. Скажем об этом, иначе числа
 * не сойдутся.
 */
function extra(rows, hub, ends) {
  const came = total(rows.filter(row => row.to === hub));
  const more = Math.round(
    (total(rows.filter(row => row.from === hub && ends.some(end => end.id === row.to))) - came) * 100)
    / 100;
  return came && more > 0 ? `Собрали ${money(came)}, а ещё ${money(more)} отправили вместе с ними` : '';
}

/** Сколько осталось от денег этого дела на счёте, где след закончился. rest: перевод → сколько от него осталось. */
function restOn({ id, out }, rows, rest) {
  const came = rows.filter(row => row.to === id), cashed = total(came.filter(row => row.channel === 'atm'));
  const left = total(came.map(row => ({ amount: rest.get(row) })));
  // себе не в счёт
  const sent = between(out, came[0].time - 1, Infinity).filter(row => row.to !== id && !rows.includes(row));
  return { id, got: total(came), cashed, left, spent: total(came) - left, sent: cashed + total(sent) };
}

/**
 * Идём по времени: деньги из дел приходят на счёт, а каждый его расход тратит то, что пришло раньше всего.
 * То, что счёт отправил до их прихода, к этим деньгам не относится. own: переводы кольца, это ещё не расход.
 */
function leftovers({ id, in: income, out }, hot, own = new Set()) {
  const left = new Map(), queue = [];
  const came = income.filter(row => hot.has(row) && row.from !== id);
  const sent = out.filter(row => row.to !== id && !own.has(row));
  let first = 0;
  // в одну и ту же минуту сначала приход
  for (const row of [...came, ...sent].sort((a, b) => a.time - b.time || (b.to === id) - (a.to === id))) {
    if (row.to === id) {
      left.set(row, row.channel === 'atm' ? 0 : row.amount);
      queue.push(row);
      continue;
    }
    for (let rest = row.amount; rest > 0 && first < queue.length;) {
      const part = Math.min(rest, left.get(queue[first]));
      left.set(queue[first], Math.round((left.get(queue[first]) - part) * 100) / 100);
      rest -= part;
      if (!left.get(queue[first])) first++;
    }
  }
  return left;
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
      text: `Судя по файлу, ${money(got)} ещё на счёте ${id}: `
        + `${sent ? 'потом он отправлял только то, что пришло раньше' : 'после этого он ничего не отправлял'}.`,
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
    text: `Разошлись по ${accounts}. ${left ? `Судя по файлу, там ещё ${money(left)}` : 'Оттуда они уже могли уйти дальше'}`
      + `${left && spent ? `, а ${money(spent)} уже ушло` : ''}.`,
    note: left
      ? `ещё на ${ends.length}${'\u00A0'}счетах, судя по файлу`
      : `Разошлись по ${accounts} и уже могли уйти дальше`,
  };
}
