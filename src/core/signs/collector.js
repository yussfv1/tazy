// Сборщик: много разных людей прислали деньги на один счёт, и почти всё сразу ушло дальше.
import { people, share, took } from '../words.js';
import { between, eachWindow, distinct, fitting, sums, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'collector', name: 'Сборщик', own: false, weight: NOSE.collector.weight,
      about: 'За двое или трое суток деньги прислали пять и больше разных людей, и ещё за сутки почти всё ушло дальше.',
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row);
    for (const account of book.accounts.values()) {
      if (account.shop) continue;
      gather(account, NOSE.collector.period, free, report);
      gather(account, NOSE.collector.slow, free, report);
      quietNotes(account, free, report);
    }
  },
};

function gather(account, period, free, report) {
  const income = account.in.filter(free), sum = sums(income);
  eachWindow(income, period, ['from'], (start, end, payers) => {
    const out = payers >= NOSE.collector.payers && whereItWent(account, income[end - 1].time, sum(start, end), free);
    if (!out) return;
    openCase(income.slice(start, end), out, report);
    return end;
  });
}

/** Платили многие, но деньги остались на счёте. Это ещё не дело, только слабая пометка. */
function quietNotes(account, free, report) {
  const income = account.in.filter(free);
  let noted = 0; // до этого места входящие уже получили пометку
  eachWindow(income, NOSE.collector.period, ['from'], (start, end, payers) => {
    if (payers < NOSE.collector.payers) return;
    for (noted = Math.max(noted, start); noted < end; noted++) {
      report.note(income[noted], 'collector', NOSE.collector.quietWeight, `На этот счёт за двое суток прислали деньги ${people(payers)}`);
    }
  });
}

/** Какими переводами собранное ушло дальше. null, если деньги остались на счёте. */
function whereItWent({ out }, last, sum, free) {
  const large = between(out, last - 1, last + NOSE.collector.drain).filter(row => row.amount >= sum * 0.2 && free(row));
  const gone = fitting(large, sum * 1.05);
  return total(gone) >= sum * NOSE.collector.share ? gone : null;
}

function openCase(batch, out, report) {
  const text = `Деньги прислали ${people(distinct(batch, 'from'))} за ${took(batch[0].time, batch.at(-1).time)}, потом ${share(total(out), total(batch))} ушло дальше`;
  report.open('collector', [...batch, ...out]);
  for (const row of [...batch, ...out]) report.note(row, 'collector', NOSE.collector.weight, text);
}
