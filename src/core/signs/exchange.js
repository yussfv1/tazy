// СВОЙ ПРИЗНАК. Обменник: клиент платит на один счёт, а другой счёт вскоре отправляет ту же сумму кому-то ещё
// или ему же, каждый раз без одной и той же комиссии. Между собой эти два счёта ничего не переводят, поэтому
// следа не видно.
import { duration, HOUR, money, percent, plural, times } from '../words.js';
import { between, distinct, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'exchange', name: 'Обменник', own: true, weight: NOSE.exchange.weight,
      about: `На один счёт приходят деньги, и не позже чем через ${duration(NOSE.exchange.wait)} другой счёт отправляет почти столько же. `
        + `Если тому же человеку, то ждём до ${plural(NOSE.exchange.back / HOUR, 'часа', 'часов', 'часов')}. `
        + `Так ${times(NOSE.exchange.deals)} или больше, и доля, которую оставили себе, всегда одна и та же.`,
    },
  ],

  find(book, report, alibi) {
    const { deals: enough, people, weight, minAmount, part } = NOSE.exchange, least = book.scaled(minAmount);
    const free = row => row.amount >= least && !alibi.has(row.id) && !report.isTaken(row);
    for (const [desks, found] of findPairs(book.rows.filter(free), book)) {
      const deals = sameFee(found.filter(({ paid, sent }) => free(paid) && free(sent)));
      if (deals.length < enough || distinct(deals.map(({ paid }) => paid), 'from') < people) continue;
      // касса продаёт билеты, а часть людей их вернула: возвратов мало, остальные деньги остались
      const income = desks.split('\n').flatMap(id => book.get(id).in).filter(row => row.amount >= least);
      if (deals.length < income.length * part) continue;
      const rows = deals.flatMap(({ paid, sent }) => [paid, sent]), came = deals.map(({ paid }) => paid);
      const fee = deals[deals.length >> 1].fee;
      const [{ to: first }] = came, both = desks.split('\n'), second = both.find(id => id !== first);
      report.open('exchange', rows, { desks: [first, second], paid: came.map(({ id }) => id), fee });
      const text = `Одному счёту заплатили, а другой вскоре отправил столько же без ${percent(fee)}: `
        + `${times(deals.length)}, вместе ${money(total(came))}`;
      for (const row of rows) report.note(row, 'exchange', weight, text);
    }
  },
};

/** Пары счетов: на один пришли деньги, а с другого вскоре ушло чуть меньше. «Счёт\nсчёт» → сделки. */
function findPairs(rows, book) {
  const { deals, wait, back, fee: [least, most] } = NOSE.exchange, pairs = new Map();
  // у счёта с парой переводов столько сделок не наберётся: большой файл так разбирается быстрее
  const busy = new Set([...book.accounts.values()].filter(own => own.in.length + own.out.length >= deals).map(
    ({ id }) => id));
  const add = (paid, sent) => {
    const fee = 1 - sent.amount / paid.amount;
    if (fee < least || fee > most || !busy.has(sent.from) || sent.from === paid.to) return;
    const key = paid.to < sent.from ? `${paid.to}\n${sent.from}` : `${sent.from}\n${paid.to}`;
    if (!pairs.has(key)) pairs.set(key, []);
    pairs.get(key).push({ paid, sent, fee });
  };
  const known = new Set(rows);
  rows.forEach((paid, i) => {
    if (!busy.has(paid.to)) return;
    for (let j = i + 1; j < rows.length && rows[j].time - paid.time <= wait; j++) {
      const sent = rows[j];
      if (sent.from !== paid.from && sent.to !== paid.to && sent.to !== paid.from) add(paid, sent);
    }
    // тому же человеку могут вернуть и позже: такое случайным не бывает
    for (const sent of between(book.get(paid.from).in, paid.time - 1, paid.time + back))
      if (known.has(sent)) add(paid, sent);
  });
  return pairs;
}

/**
 * Самая большая группа сделок с одной и той же комиссией. Раскладываем сделки по корзинам, у которых комиссия почти
 * одна и та же. Корзины идут внахлёст, чтобы не разрезать группу по границе: так хватает двух проходов.
 */
function sameFee(deals) {
  const { same } = NOSE.exchange, baskets = new Map();
  for (const deal of deals) for (const shift of [0, 0.5]) {
    const key = `${shift} ${Math.floor(deal.fee / same + shift)}`;
    if (!baskets.has(key)) baskets.set(key, []);
    baskets.get(key).push(deal);
  }
  const best = [...baskets.values()].map(eachOnce).reduce((a, b) => (b.length > a.length ? b : a), []);
  const least = Math.min(...best.map(({ fee }) => fee));
  return eachOnce(deals.filter(({ fee }) =>
    fee >= least && fee - least <= same)).sort((a, b) => a.paid.time - b.paid.time);
}

/** Один перевод идёт только в одну сделку. */
function eachOnce(deals) {
  const used = new Set();
  return deals.filter(({ paid, sent }) => {
    if (used.has(paid.id) || used.has(sent.id)) return false;
    used.add(paid.id).add(sent.id);
    return true;
  });
}
