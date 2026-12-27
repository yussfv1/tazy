// Помощник «Пирамиды»: проценты. Человек принёс деньги, ему дважды заплатили один и тот же небольшой процент,
// и он принёс ещё больше. Взнос ему не вернули, а платят из денег следующих.
import { between, groupBy } from '../ledger.js';
import { NOSE } from '../nose.js';

/** Кому платили проценты: { stake, payouts, more } по одному на человека. */
export function findInterest(account, free, minAmount) {
  const { times, share: [least, most], more, period } = NOSE.pyramid.interest, found = [];
  const paid = groupBy(account.in.filter(free), row => row.from);
  for (const [id, back] of groupBy(account.out.filter(free), row => row.to)) {
    const own = paid.get(id) ?? [], stake = own.find(row => row.amount >= minAmount && row.time <= back[0].time);
    if (!stake) continue;
    const payouts = between(back, stake.time, stake.time + period)
      .filter(row => row.amount >= stake.amount * least && row.amount <= stake.amount * most);
    const regular = [...groupBy(payouts, row => row.amount).values()].find(rows => rows.length >= times);
    const again = regular && own.find(row => row.time > regular[0].time && row.amount >= stake.amount * more);
    if (again) found.push({ stake, payouts: regular, more: again });
  }
  return found;
}
