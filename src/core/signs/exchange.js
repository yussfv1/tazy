// СВОЙ ПРИЗНАК. Обменник: клиент платит на один счёт, а другой счёт тут же отправляет ту же сумму кому-то ещё,
// каждый раз без одной и той же комиссии. Между собой эти два счёта ничего не переводят, поэтому следа не видно.
import { duration, money, percent, times } from '../words.js';
import { distinct, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'exchange', name: 'Обменник', own: true, weight: NOSE.exchange.weight,
      about: `На один счёт приходят деньги, и не позже чем через ${duration(NOSE.exchange.wait)} другой счёт отправляет почти столько же. `
        + `Так ${times(NOSE.exchange.deals)} или больше, и доля, которую оставили себе, всегда одна и та же.`,
    },
  ],

  find(book, report, alibi) {
    const { deals: enough, people, weight, minAmount } = NOSE.exchange, least = book.scaled(minAmount);
    const free = row => row.amount >= least && !alibi.has(row.id) && !report.isTaken(row);
    for (const [desks, found] of findPairs(book.rows.filter(free), book)) {
      const deals = sameFee(found.filter(({ paid, sent }) => free(paid) && free(sent)));
      if (deals.length < enough || distinct(deals.map(({ paid }) => paid), 'from') < people) continue;
      const rows = deals.flatMap(({ paid, sent }) => [paid, sent]), came = deals.map(({ paid }) => paid);
      const fee = deals[deals.length >> 1].fee;
      const [{ to: first }] = came, both = desks.split('\n'), second = both.find(id => id !== first);
      report.open('exchange', rows, { desks: [first, second], paid: came.map(({ id }) => id), fee });
      const text = `Одному счёту заплатили, а другой сразу отправил столько же без ${percent(fee)}: `
        + `${times(deals.length)}, вместе ${money(total(came))}`;
      for (const row of rows) report.note(row, 'exchange', weight, text);
    }
  },
};

/** Пары счетов: на один пришли деньги, а с другого вскоре ушло чуть меньше. «Счёт\nсчёт» → сделки. */
function findPairs(rows, book) {
  const { deals, wait, fee: [least, most] } = NOSE.exchange, pairs = new Map();
  // у счёта с парой переводов столько сделок не наберётся: большой файл так разбирается быстрее
  const busy = new Set([...book.accounts.values()].filter(own => own.in.length + own.out.length >= deals).map(({ id }) => id));
  rows.forEach((paid, i) => {
    if (!busy.has(paid.to)) return;
    for (let j = i + 1; j < rows.length && rows[j].time - paid.time <= wait; j++) {
      const sent = rows[j], fee = 1 - sent.amount / paid.amount;
      if (fee < least || fee > most || !busy.has(sent.from)) continue;
      if (sent.from === paid.to || sent.from === paid.from || sent.to === paid.to) continue;
      const key = paid.to < sent.from ? `${paid.to}\n${sent.from}` : `${sent.from}\n${paid.to}`;
      if (!pairs.has(key)) pairs.set(key, []);
      pairs.get(key).push({ paid, sent, fee });
    }
  });
  return pairs;
}

/** Самая большая группа сделок с одной и той же комиссией. Один перевод идёт только в одну сделку. */
function sameFee(deals) {
  const sorted = [...deals].sort((a, b) => a.fee - b.fee);
  let best = [];
  sorted.forEach(({ fee }, start) => {
    const used = new Set();
    const group = sorted.slice(start).filter(({ fee: other, paid, sent }) => {
      if (other - fee > NOSE.exchange.same || used.has(paid.id) || used.has(sent.id)) return false;
      used.add(paid.id).add(sent.id);
      return true;
    });
    if (group.length > best.length) best = group;
  });
  return best.sort((a, b) => a.paid.time - b.paid.time);
}
