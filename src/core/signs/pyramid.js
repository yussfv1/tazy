// СВОЙ ПРИЗНАК. Пирамида: вкладчики получают больше, чем принесли, но платят им деньгами следующих вкладчиков.
// Первые довольны и зовут друзей, а последние теряют всё. Поодиночке каждый перевод выглядит обычным.
import { HOUR, money, people } from '../words.js';
import { between, distinct, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'pyramid', name: 'Пирамида', own: true, weight: NOSE.pyramid.weight,
      about: 'Трое или больше принесли деньги на счёт и получили обратно с прибылью, и перед каждой выплатой кто-то другой приносил новые.',
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row);
    for (const account of book.accounts.values()) {
      if (account.shop || account.hub || account.out.length < NOSE.pyramid.people) continue;
      const paid = findPayouts(account, free, book.scaled(NOSE.pyramid.minAmount));
      if (new Set(paid.map(({ payout }) => payout.to)).size < NOSE.pyramid.people) continue;
      const rows = [...new Set(paid.flatMap(({ stake, fresh, payout }) => [stake, fresh, payout]))];
      const back = paid.map(({ payout }) => payout), again = takenAgain(back, book, free);
      report.open('pyramid', [...rows, ...again.flat()], { hub: account.id, next: again.map(([{ to }]) => to) });
      const text = `Счёт вернул с прибылью ${money(total(back))}, их получили ${people(distinct(back, 'to'))}, а перед каждой выплатой кто-то другой приносил новые деньги`;
      for (const row of rows) report.note(row, 'pyramid', NOSE.pyramid.weight, text);
      for (const more of again) for (const row of more)
        report.note(row, 'pyramid', NOSE.pyramid.weight,
          `${people(more.length)} получили деньги из пирамиды и принесли ещё больше на другой счёт, вместе ${money(total(more))}`);
    }
  },
};

/**
 * Выплаты: stake человек принёс раньше, payout получил обратно, fresh незадолго до этого принёс кто-то другой.
 * Одни и те же новые деньги дважды не выплатить, поэтому помним, сколько от каждого взноса осталось.
 */
function findPayouts(account, free, minAmount) {
  const { period, profit: [least, most], fresh: wait, share } = NOSE.pyramid, used = new Set(), spent = new Map();
  const left = row => row.amount - (spent.get(row) ?? 0), found = [];
  for (const payout of account.out.filter(free)) {
    const isStake = row => row.from === payout.to && row.amount >= minAmount && !used.has(row.id) && free(row)
      && payout.amount >= row.amount * least && payout.amount <= row.amount * most;
    const stake = between(account.in, payout.time - period, payout.time).find(isStake);
    if (!stake) continue;
    const fresh = between(account.in, Math.max(stake.time, payout.time - wait * HOUR), payout.time)
      .findLast(row => row.from !== payout.to && left(row) >= payout.amount * share && free(row));
    if (!fresh) continue;
    used.add(stake.id);
    spent.set(fresh, (spent.get(fresh) ?? 0) + payout.amount);
    found.push({ stake, payout, fresh });
  }
  return found;
}

/** Второй круг: трое или больше получили выплату и отнесли ещё больше на один и тот же новый счёт. */
function takenAgain(back, book, free) {
  const { again, people: enough } = NOSE.pyramid;
  const isNew = id => id !== back[0].from && !book.get(id).shop && !book.get(id).hub;
  const carried = back.map(payout => between(book.get(payout.to).out, payout.time, payout.time + again)
    .find(row => row.amount > payout.amount && isNew(row.to) && free(row))).filter(Boolean);
  return [...groupBy(new Set(carried), row => row.to).values()].filter(rows => distinct(rows, 'from') >= enough);
}
