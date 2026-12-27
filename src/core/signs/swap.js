// СВОЙ ПРИЗНАК. Подмена: разные люди раньше платили каждый своему получателю, а теперь все эти суммы идут на один счёт.
// Так бывает, когда людям прислали письмо «у нас новые реквизиты». Сами по себе эти платежи обычные.
import { DAY, money, people } from '../words.js';
import { distinct, eachWindow, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';
import { goneAfter } from './gone.js';

export default {
  finds: [
    {
      id: 'swap', name: 'Подмена', own: true, weight: NOSE.swap.weight,
      about: `${people(NOSE.swap.people)} или больше уже платили одни и те же суммы, каждый своему получателю. `
        + `А потом все эти суммы за ${NOSE.swap.period / DAY} дня пришли на один и тот же счёт.`,
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row), bills = new Map();
    const billsOf = id => {
      if (!bills.has(id)) bills.set(id, groupBy(book.get(id).out, row => row.amount));
      return bills.get(id);
    };
    for (const account of book.accounts.values()) {
      if (account.shop || account.hub || distinct(account.in, 'from') < NOSE.swap.people) continue;
      const moved = account.in.filter(free)
        .map(row => ({ row, time: row.time, from: row.from, amount: row.amount, before: usualPlace(row, billsOf) }))
        .filter(({ before }) => before);
      const caught = new Set();
      eachWindow(moved, NOSE.swap.period, ['from', 'before', 'amount'], (start, end, ...counts) => {
        const [payers, places, sums] = counts;
        // у складчины прежний получатель общий, а суммы одинаковые
        if (Math.min(payers, places) < NOSE.swap.people || sums < 2) return;
        for (const { row } of moved.slice(start, end)) caught.add(row);
      });
      if (caught.size) openCase(account, [...caught], free, report);
    }
  },
};

/** Кому этот человек раньше платил ровно столько же, и не один раз. */
function usualPlace({ from, to, amount, time }, billsOf) {
  const same = billsOf(from).get(amount).filter(row => row.time < time && row.time >= time - NOSE.swap.memory);
  const last = same.findLast(row => row.to !== to)?.to;
  return last !== from && same.filter(row => row.to === last).length >= NOSE.swap.before ? last : undefined;
}

function openCase(account, paid, free, report) {
  const rows = [...paid, ...goneAfter(account, paid, free)], who = people(distinct(paid, 'from'));
  report.open('swap', rows, { hub: account.id });
  const text = `${who} раньше платили эти же суммы другим, каждый своему получателю. Теперь всё пришло на один счёт, `
    + `вместе ${money(total(paid))}`;
  const further = `Деньги пошли дальше с этого счёта. ${text}`;
  for (const row of rows) report.note(row, 'swap', NOSE.swap.weight, row.to === account.id ? text : further);
}
