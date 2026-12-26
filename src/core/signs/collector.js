// Сборщик: много разных людей прислали деньги на один счёт, и почти всё сразу ушло дальше.
import { HOUR, duration, people } from '../words.js';
import { between, distinct, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    { id: 'collector', name: 'Сборщик', own: false, weight: NOSE.collector.weight, about: 'За двое суток деньги прислали пять и больше разных людей, и почти всё ушло дальше.' },
  ],

  find(book, report, alibi) {
    for (const account of book.accounts.values()) {
      if (account.shop) continue;
      const income = account.in.filter(row => !alibi.has(row.id) && !report.isTaken(row));
      for (let i = 0; i < income.length; i++) {
        const batch = widest(income, i);
        if (!batch || batch.some(row => report.isTaken(row))) continue;
        inspect(account, batch, report);
      }
    }
  },
};

/** Самая длинная пачка входящих за двое суток, начиная с номера i. */
function widest(income, i) {
  const { payers, period } = NOSE.collector;
  const batch = between(income, income[i].time - 1, income[i].time + period);
  return distinct(batch, 'from') >= payers ? batch : null;
}

function inspect(account, batch, report) {
  const { drain, share, weight, quietWeight } = NOSE.collector;
  const sum = total(batch), last = batch.at(-1).time, count = people(distinct(batch, 'from'));
  const out = between(account.out, last, last + drain).filter(row => row.amount >= sum * 0.2 && !report.isTaken(row));
  const gone = total(out);

  if (out.length && gone >= sum * share && gone <= sum * 1.05) {
    const percent = Math.round(gone / sum * 100);
    const text = `Деньги прислали ${count} за ${duration(Math.max(HOUR, last - batch[0].time))}, потом ${percent}% ушло дальше`;
    report.open('collector', [...batch, ...out]);
    for (const row of [...batch, ...out]) report.note(row, 'collector', weight, text);
  } else {
    for (const row of batch) {
      if (!report.reasons.get(row.id)?.some(reason => reason.sign === 'collector')) {
        report.note(row, 'collector', quietWeight, `На этот счёт за двое суток прислали деньги ${count}`);
      }
    }
  }
}
