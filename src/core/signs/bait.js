// СВОЙ ПРИЗНАК. Наживка: счёт раздаёт людям небольшие суммы, а они вскоре присылают ему в разы больше.
// Так работают «инвестиции»: сначала человеку показывают лёгкую прибыль, потом он отдаёт всё, что накопил.
import { money, people, share } from '../words.js';
import { between, distinct, fitting, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'bait', name: 'Наживка', own: true, weight: NOSE.bait.weight,
      about: `Счёт отправил людям небольшие суммы, и за полтора дня трое или больше вернули ему в ${NOSE.bait.ratio} и больше раза крупнее.`,
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row);
    for (const account of book.accounts.values()) {
      if (account.shop || account.hub || account.out.length < NOSE.bait.people) continue;
      const bites = findBites(account, free);
      for (let start = 0, end; start < bites.length; start = end) {
        end = start + 1;
        while (end < bites.length && bites[end].given.time - bites[start].given.time <= NOSE.bait.period) end++;
        const caught = bites.slice(start, end);
        if (new Set(caught.map(({ given }) => given.to)).size >= NOSE.bait.people)
          openCase(account, caught, free, report);
      }
    }
  },
};

/** Пары: сколько дали человеку и сколько он потом вернул. */
function findBites(account, free) {
  const { answer, ratio } = NOSE.bait, used = new Set(), bites = [];
  for (const given of account.out.filter(free)) {
    const back = between(account.in, given.time, given.time + answer)
      .find(row => row.from === given.to && row.amount >= given.amount * ratio && !used.has(row.id) && free(row));
    if (!back) continue;
    used.add(back.id);
    bites.push({ given, back });
  }
  return bites;
}

function openCase(account, caught, free, report) {
  const given = caught.map(bite => bite.given), back = caught.map(bite => bite.back), rows = [...given, ...back];
  const last = back.reduce((time, row) => Math.max(time, row.time), 0);
  const later = between(account.out, last - 1, last + NOSE.collector.drain).filter(row =>
    !rows.includes(row) && row.amount >= total(back) * 0.2 && free(row));
  const gone = fitting(later, total(back) * 1.05);
  report.open('bait', [...rows, ...gone], { hub: account.id });
  const text = `Счёт раздал ${money(total(given))}, а ${people(distinct(back, 'from'))} вернули ему ${money(total(back))}`;
  for (const row of rows) report.note(row, 'bait', NOSE.bait.weight, text);
  for (const row of gone)
    report.note(row, 'bait', NOSE.bait.weight, `${text}, и ${share(total(gone), total(back))} ушло дальше`);
}
