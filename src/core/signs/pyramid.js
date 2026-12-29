// СВОЙ ПРИЗНАК. Пирамида: вкладчики получают больше, чем принесли, но платят им деньгами следующих вкладчиков.
// Первые довольны и зовут друзей, а последние теряют всё. Поодиночке каждый перевод выглядит обычным.
import { money, people, toPeople } from '../words.js';
import { between, distinct, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';
import { findInterest } from './interest.js';

export default {
  finds: [
    {
      id: 'pyramid', name: 'Пирамида', own: true, weight: NOSE.pyramid.weight,
      about: 'Трое или больше принесли деньги на счёт и получили обратно с прибылью, и каждую выплату покрыли новые деньги других людей. '
        + 'Или людям раз за разом платили одинаковый процент, а они приносили ещё больше.',
    },
  ],

  find(book, report, alibi) {
    // на подарок скидываются и ничего не ждут обратно, а здесь деньги возвращают с прибылью
    const free = row => !report.isTaken(row) && (alibi.get(row.id)?.kind ?? 'gift') === 'gift';
    for (const account of book.accounts.values()) {
      if (account.shop || account.hub || account.out.length < NOSE.pyramid.people) continue;
      if (openInterest(account, free, book, report, alibi)) continue;
      const paid = findPayouts(account, free, book.scaled(NOSE.pyramid.minAmount));
      if (new Set(paid.map(({ payout }) => payout.to)).size < NOSE.pyramid.people || !livesByPayouts(account, paid))
        continue;
      const rows = [...new Set([
        ...paid.flatMap(({ stake, fresh, payout }) => [stake, ...fresh, payout]), ...lastStakes(account, paid, free),
      ])];
      const back = paid.map(({ payout }) => payout), again = takenAgain(back, book, free);
      report.open('pyramid', [...rows, ...again.flat()], { hub: account.id, next: again.map(([{ to }]) => to) });
      const text = `Счёт вернул с прибылью ${money(total(back))}, их получили ${people(distinct(back, 'to'))}, `
        + 'а каждую выплату покрыли новые деньги других людей';
      for (const row of [...rows, ...again.flat()]) alibi.delete(row.id);
      for (const row of rows) report.note(row, 'pyramid', NOSE.pyramid.weight, text);
      for (const more of again) for (const row of more)
        report.note(row, 'pyramid', NOSE.pyramid.weight,
          `${people(more.length)} получили деньги из пирамиды и принесли ещё больше на другой счёт, вместе ${money(total(more))}`);
    }
  },
};

/** Счёт платит проценты. Кроме тех, кому платили, в деле и остальные, кто за это время принёс не меньше. */
function openInterest(account, free, book, report, alibi) {
  const paid = findInterest(account, free, book.scaled(NOSE.pyramid.minAmount)), { after } = NOSE.pyramid;
  if (paid.length < NOSE.pyramid.interest.people) return false;
  const own = paid.flatMap(({ stake, more }) => [stake, more]), back = paid.flatMap(({ payouts }) => payouts);
  const known = [...own, ...back].sort((a, b) => a.time - b.time), least = Math.min(...own.map(row => row.amount));
  const others = between(account.in, known[0].time - after, known.at(-1).time + after)
    .filter(row => row.amount >= least && free(row));
  const income = [...new Set([...own, ...others])], rows = [...income, ...back];
  if (distinct(income, 'from') < NOSE.pyramid.interest.investors) return false; // двое это ещё не вкладчики, а родители
  report.open('pyramid', rows, { hub: account.id, next: [], interest: true });
  const text = `Счёт раз за разом платил ${toPeople(paid.length)} одинаковый процент, а они приносили ещё больше. `
    + `Всего туда принесли ${money(total(income))}`;
  for (const row of rows) {
    alibi.delete(row.id);
    report.note(row, 'pyramid', NOSE.pyramid.weight, text);
  }
  return true;
}

/**
 * Выплаты: stake человек принёс раньше, payout получил обратно, fresh принесли между ними другие люди.
 * Одни и те же новые деньги дважды не выплатить, поэтому помним, сколько от каждого взноса осталось.
 */
function findPayouts(account, free, minAmount) {
  const { period, profit: [least, most], share, part } = NOSE.pyramid, used = new Set(), spent = new Map(), found = [];
  for (const payout of account.out.filter(free)) {
    const isStake = row => row.from === payout.to && row.amount >= minAmount && !used.has(row.id) && free(row)
      && payout.amount >= row.amount * least && payout.amount <= row.amount * most;
    const stake = between(account.in, payout.time - period, payout.time).find(isStake);
    if (!stake) continue;
    const newcomers = between(account.in, stake.time, payout.time)
      .filter(row => row.from !== payout.to && row.amount >= stake.amount * part && free(row)).reverse();
    const fresh = takeFrom(newcomers, payout.amount * share, spent);
    if (!fresh) continue;
    used.add(stake.id);
    found.push({ stake, payout, fresh });
  }
  return found;
}

/** У пирамиды выплаты это главное дело. А у обычного счёта, где много переводов туда и сюда, они совпали случайно. */
function livesByPayouts({ out }, paid) {
  const sent = between(out, paid[0].payout.time - 1, paid.at(-1).payout.time + 1);
  return paid.length >= sent.length * NOSE.pyramid.most;
}

/** Набрать нужную сумму из новых взносов, начиная с последнего. null, если их не хватило. */
function takeFrom(newcomers, need, spent) {
  const taken = new Map();
  for (const row of newcomers) {
    const left = row.amount - (spent.get(row) ?? 0);
    if (left <= 0) continue;
    taken.set(row, Math.min(left, need));
    need -= taken.get(row);
    if (need > 0) continue;
    for (const [other, part] of taken) spent.set(other, (spent.get(other) ?? 0) + part);
    return [...taken.keys()];
  }
  return null;
}

/** Последние вкладчики: принесли не меньше остальных, пока шли выплаты и сразу после, а сами ничего не получили. */
function lastStakes(account, paid, free) {
  const least = Math.min(...paid.map(({ stake }) => stake.amount)), back = new Set(paid.map(({ payout }) => payout.to));
  const payers = groupBy(account.in, row => row.from);
  return between(account.in, paid[0].stake.time, paid.at(-1).payout.time + NOSE.pyramid.after)
    // кто платит сюда снова и снова, тот скорее знакомый, а не вкладчик
    .filter(row => row.amount >= least && !back.has(row.from) && payers.get(row.from).length === 1 && free(row));
}

/** Второй круг: трое или больше получили выплату и отнесли ещё больше на один и тот же новый счёт. */
function takenAgain(back, book, free) {
  const { again, people: enough } = NOSE.pyramid;
  const isNew = id => id !== back[0].from && !book.get(id).shop && !book.get(id).hub;
  const carried = back.map(payout => between(book.get(payout.to).out, payout.time, payout.time + again)
    .find(row => row.amount > payout.amount && isNew(row.to) && free(row))).filter(Boolean);
  return [...groupBy(new Set(carried), row => row.to).values()].filter(rows => distinct(rows, 'from') >= enough);
}
