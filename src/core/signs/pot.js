// Помощник «Кольца»: общая касса. Люди сложили деньги на один счёт, они перешли на второй, а оттуда вернулись
// к некоторым из тех же людей. Так ходят деньги у подпольных казино и тотализаторов.
import { between, distinct, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';

/** Списки { till: куда сложили, payer: откуда вернули, rows } */
export function findPots(book, free, minAmount) {
  const { people, wait, share } = NOSE.ring.pot;
  const found = [];
  const used = new Set();
  const isFree = row => free(row) && !used.has(row);
  for (const till of book.accounts.values()) {
    if (till.shop || till.hub || till.in.length < people) continue;
    for (const moved of till.out) {
      const second = book.get(moved.to);
      if (moved.amount < minAmount || !isFree(moved) || second.shop || second.hub || moved.to === till.id) continue;
      const bets = between(till.in, moved.time - wait, moved.time).filter(row => isFree(row) && row.from !== moved.to);
      if (distinct(bets, 'from') < people || moved.amount > total(bets) || moved.amount < total(bets) * share) continue;
      const players = new Set(bets.map(row => row.from));
      const back = between(second.out, moved.time - 1,
        moved.time + wait)
        .filter(row => players.has(row.to) && isFree(row));
      if (distinct(back, 'to') < people || total(back) > moved.amount || total(back) < moved.amount * share) continue;
      if (isRefund(bets, back)) continue;
      const rows = [...bets, moved, ...back];
      for (const row of rows) used.add(row);
      found.push({ till: till.id, payer: second.id, rows });
    }
  }
  return found;
}

/** Каждому вернули ровно столько, сколько он внёс: поездка отменилась. В игре так не бывает. */
function isRefund(bets, back) {
  const own = groupBy(bets, row => row.from);
  return [...groupBy(back, row => row.to)].every(([id, rows]) => total(rows) === total(own.get(id)));
}
