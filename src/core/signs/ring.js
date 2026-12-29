// СВОЙ ПРИЗНАК. Кольцо: деньги прошли через несколько счетов и вернулись туда, откуда вышли.
// Так накручивают обороты и запутывают след. В списке примеров из условия этого признака нет.
import { money, people, percent, plural, share, took } from '../words.js';
import { between, distinct, total } from '../ledger.js';
import { NOSE } from '../nose.js';
import { findPots } from './pot.js';

export default {
  finds: [
    {
      id: 'ring', name: 'Кольцо', own: true, weight: NOSE.ring.weight,
      about: `Деньги, от ${money(NOSE.ring.minAmount)}, прошли по кругу через 3–6 счетов и за трое суток почти целиком вернулись к началу. `
        + 'Или четверо и больше вернули деньги отправителю, и каждый оставил себе одну и ту же долю. '
        + 'Или люди сложились на один счёт, а деньги вернулись к ним со второго.',
    },
  ],

  find(book, report, alibi) {
    const { weight } = NOSE.ring, minAmount = book.scaled(NOSE.ring.minAmount);
    const free = row => !alibi.has(row.id) && !report.isTaken(row);
    for (const first of book.rows) {
      if (first.amount < minAmount || !free(first) || !comesBack(book, first)) continue;
      const ring = closeRing(book, [first], free, new Set());
      if (!ring) continue;
      const time = took(first.time, ring.at(-1).time);
      report.open('ring', ring);
      for (const row of ring) {
        report.note(
          row, 'ring', weight,
          `Деньги прошли круг через ${plural(ring.length, 'счёт', 'счёта', 'счетов')} и за ${time} вернулись к началу: `
            + share(ring.at(-1).amount, first.amount),
        );
      }
    }
    for (const { rows, till, payer } of findPots(book, free, minAmount)) {
      const bets = rows.filter(row => row.to === till), back = rows.filter(row => row.from === payer);
      const winners = [...new Set(back.map(row => row.to))];
      report.open('ring', rows, { till, payer, winners });
      const text = `${people(distinct(bets, 'from'))} сложили ${money(total(bets))} на один счёт, `
        + `а ${people(winners.length)} из них получили деньги обратно с другого`;
      for (const row of rows) report.note(row, 'ring', weight, text);
    }
    for (const account of book.accounts.values()) {
      if (account.shop || account.hub) continue;
      for (const pairs of sameFees(findReturns(account, minAmount, free))) {
        const rows = pairs.flatMap(({ sent, back }) => [sent, back]), fee = pairs[0].fee;
        report.open('ring', rows, { hub: account.id, fee });
        const text = `${people(pairs.length)} вернули деньги отправителю, и каждый оставил себе ${percent(fee)}`;
        for (const row of rows) report.note(row, 'ring', weight, text);
      }
    }
  },
};

/** Кто вернул почти всё, что ему прислали: { sent, back, fee: какую долю оставил себе } */
function findReturns(account, minAmount, free) {
  const { share: least, back: wait } = NOSE.ring, used = new Set(), known = new Set();
  return account.out.filter(row => row.amount >= minAmount && free(row)).flatMap(sent => {
    const back = between(account.in, sent.time, sent.time + wait).find(row => row.from === sent.to && !used.has(row)
      && row.amount < sent.amount && row.amount >= sent.amount * least && free(row));
    if (!back || known.has(sent.to)) return [];
    used.add(back);
    known.add(sent.to);
    return [{ sent, back, fee: 1 - back.amount / sent.amount }];
  });
}

/** Собираем вместе тех, у кого доля совпала до сотых процента. */
function sameFees(pairs) {
  const groups = [];
  for (const pair of pairs.sort((a, b) => a.fee - b.fee)) {
    if (groups.length && pair.fee - groups.at(-1)[0].fee <= NOSE.ring.sameFee) groups.at(-1).push(pair);
    else groups.push([pair]);
  }
  return groups.filter(group => group.length >= NOSE.ring.people);
}

/** Пришло ли потом на этот же счёт хоть что-то похожее. Если нет, круг не замкнётся, и искать его незачем. */
function comesBack(book, { from, time, amount }) {
  const { period, whole } = NOSE.ring;
  return between(book.get(from).in, time - 1, time + period)
    .some(row => row.amount >= amount * whole && row.amount <= amount && row.from !== from);
}

/**
 * Ищем продолжение пути, пока он не вернётся на первый счёт.
 * dead: переводы, после которых круг не замкнулся. Второй раз по ним не идём, иначе на сотне одинаковых переводов
 * подряд вариантов станет больше, чем можно перебрать.
 */
function closeRing(book, path, free, dead) {
  const { period, share: least, whole, maxSteps } = NOSE.ring;
  const first = path[0], last = path.at(-1);
  if (last.to === first.from) return path.length >= 3 && last.amount >= first.amount * whole ? path : null;
  if (path.length >= maxSteps || book.get(last.to).hub) return null;

  const visited = new Set(path.slice(1).map(row => row.from));
  for (const next of between(book.get(last.to).out, last.time - 1, first.time + period)) {
    if (next.amount > last.amount || next.amount < last.amount * least || visited.has(next.to)) continue;
    const key = `${path.length} ${next.id}`; // чем дальше зашли, тем меньше шагов осталось, поэтому номер шага важен
    if (dead.has(key) || !free(next)) continue;
    const ring = closeRing(book, [...path, next], free, dead);
    if (ring) return ring;
    dead.add(key);
  }
  return null;
}
