// СВОЙ ПРИЗНАК. Дубль: ту же сумму сразу платят второй раз, но уже другому, и этот другой всё время один и тот же.
// Так крадут внутри фирмы: в ведомость вписывают несуществующих людей, а возврат покупателю проводят дважды.
import { duration, money, times } from '../words.js';
import { between, distinct, eachWindow, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'double', name: 'Дубль', own: true, weight: NOSE.double.weight,
      about: 'Со счёта платят разным людям, а потом те же самые суммы ещё раз уходят на один и тот же счёт: '
        + `три и больше разных сумм, каждая не позже чем через ${duration(NOSE.double.wait)} после первой.`,
    },
  ],

  find(book, report, alibi) {
    const { count, period, weight } = NOSE.double, minTotal = book.scaled(NOSE.double.minTotal);
    for (const account of book.accounts.values()) {
      if (account.out.length < count * 2) continue;
      for (const [to, rows] of groupBy(account.out, row => row.to)) {
        if (rows.length < count || book.get(to).shop) continue;
        const copies = findCopies(account, rows).filter(row => !report.isTaken(row));
        eachWindow(copies, period, ['amount'], (start, end, sums) => {
          const batch = copies.slice(start, end);
          if (sums < count || total(batch) < minTotal) return;
          report.open('double', batch);
          const text = `На этот счёт ${times(batch.length)} ушла та же сумма, что незадолго до этого ушла кому-то другому, `
            + `вместе ${money(total(batch))}`;
          for (const row of batch) {
            alibi.delete(row.id); // платёж провели вместе с зарплатой, но зарплатой он не был
            report.note(row, 'double', weight, text);
          }
          return end;
        });
      }
    }
  },
};

/** Переводы, у которых есть двойник: ровно та же сумма незадолго до этого ушла с того же счёта другому человеку. */
function findCopies(account, rows) {
  const used = new Set();
  return rows.filter(row => {
    const first = between(account.out, row.time - NOSE.double.wait - 1, row.time)
      .findLast(other => other.amount === row.amount && other.to !== row.to && !used.has(other.id));
    if (first) used.add(first.id);
    return first;
  });
}
