// СВОЙ ПРИЗНАК. Стая: несколько счетов почти одновременно платят одним и тем же людям.
// Поодиночке такие переводы обычные. Странно, что чужие друг другу счета действуют как один человек.
import { duration, money, plural, took } from '../words.js';
import { distinct, total } from '../ledger.js';
import { NOSE } from '../nose.js';

const accounts = count => plural(count, 'счёт', 'счёта', 'счетов');

export default {
  finds: [
    {
      id: 'pack', name: 'Стая', own: true, weight: NOSE.pack.weight,
      about: `Три и больше счёта платят одним и тем же трём или больше людям, и каждый раз почти одновременно: разница до ${duration(NOSE.pack.period)}. `
        + 'Похоже, всеми управляет один человек.',
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row);
    for (const rows of findPacks(book, free)) {
      const senders = distinct(rows, 'from');
      if (senders < NOSE.pack.accounts || total(rows) < book.scaled(NOSE.pack.minTotal)) continue;
      if (isSavingsCircle(rows)) {
        for (const row of rows)
          report.note(row, 'circle', 0, 'Похоже на кассу взаимопомощи: люди по очереди скидываются друг другу поровну');
        continue;
      }
      report.open('pack', rows);
      const text = `${accounts(senders)} за ${took(rows[0].time, rows.at(-1).time)} заплатили одним и тем же людям, вместе ${money(total(rows))}`;
      for (const row of rows) report.note(row, 'pack', NOSE.pack.weight, text);
    }
  },
};

/**
 * Касса взаимопомощи: все вносят одинаково, и почти каждый получатель сам тоже платит. У чужих посредников так
 * не бывает.
 */
function isSavingsCircle(rows) {
  const payers = new Set(rows.map(row => row.from)), receivers = [...new Set(rows.map(row => row.to))];
  return distinct(rows, 'amount') === 1 && receivers.filter(id => payers.has(id)).length > receivers.length / 2;
}

/** Счета, которые сошлись у трёх и больше общих получателей, и переводы, на которых они сошлись. */
function findPacks(book, free) {
  const pairs = new Map(); // «счёт счёт» → их общие получатели и переводы
  for (const { id, shop, hub, in: all } of book.accounts.values()) {
    if (shop || hub) continue;
    const income = all.filter(free);
    income.forEach((row, i) => {
      for (const other of income.slice(i + 1, i + 1 + NOSE.pack.near)) {
        if (other.time - row.time > NOSE.pack.period) break;
        if (other.from === row.from) continue;
        const key = [row.from, other.from].sort().join('\n');
        if (!pairs.has(key)) pairs.set(key, { receivers: new Set(), rows: new Set() });
        const pair = pairs.get(key);
        pair.receivers.add(id);
        pair.rows.add(row).add(other);
      }
    });
  }

  const packOf = new Map(); // счёт → переводы его стаи
  for (const { receivers, rows } of pairs.values()) {
    if (receivers.size < NOSE.pack.receivers) continue;
    const joined = new Set(rows);
    for (const { from } of rows) for (const row of packOf.get(from) ?? []) joined.add(row);
    for (const { from } of joined) packOf.set(from, joined);
  }
  return [...new Set(packOf.values())].map(rows => [...rows].sort((a, b) => a.time - b.time));
}
