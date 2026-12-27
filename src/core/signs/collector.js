// Сборщик: много разных людей прислали деньги на один счёт, и почти всё сразу ушло дальше.
import { HOUR, duration, gap, people } from '../words.js';
import { eachWindow, distinct, range, sums, total } from '../ledger.js';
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

/** Какими переводами собранное ушло дальше. null, если деньги остались или ушло намного больше, чем собрали. */
function whereItWent({ out }, last, sum, free) {
  const { drain, share } = NOSE.collector, [from, to] = range(out, last, last + drain), gone = [];
  let left = sum * 1.05;
  for (let i = from; i < to; i++) {
    if (out[i].amount < sum * 0.2 || !free(out[i])) continue;
    left -= out[i].amount;
    if (left < 0) return null;
    gone.push(out[i]);
  }
  return total(gone) >= sum * share ? gone : null;
}

function openCase(batch, out, report) {
  const percent = Math.round(total(out) / total(batch) * 100), time = Math.max(HOUR, gap(batch[0].time, batch.at(-1).time));
  const text = `Деньги прислали ${people(distinct(batch, 'from'))} за ${duration(time)}, потом ${percent}% ушло дальше`;
  report.open('collector', [...batch, ...out]);
  for (const row of [...batch, ...out]) report.note(row, 'collector', NOSE.collector.weight, text);
}
