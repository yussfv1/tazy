// Дробление: большую сумму разрезали на куски чуть ниже круглого порога, чтобы не привлекать внимание.
import { money, transfers } from '../words.js';
import { eachWindow, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'split', name: 'Дробление', own: false, weight: NOSE.split.weight,
      about: 'Три и больше перевода за сутки чуть ниже круглой суммы: 49 900 вместо 50 000.',
    },
  ],

  find(book, report, alibi) {
    const { count, period, weight } = NOSE.split;
    for (const account of book.accounts.values()) {
      const near = account.out.filter(row => belowRound(row.amount) && !alibi.has(row.id) && !report.isTaken(row));
      for (const list of groupBy(near, row => row.to).values()) {
        eachWindow(list, period, [], (start, end) => {
          if (end - start < count) return;
          const batch = list.slice(start, end);
          report.open('split', batch);
          const text = `${transfers(batch.length)} чуть ниже круглой суммы на один и тот же счёт, вместе ${money(total(batch))}`;
          for (const row of batch) report.note(row, 'split', weight, text);
          return end;
        });
      }
    }
  },
};

export const belowRound = amount => NOSE.split.rounds.some(round => amount < round && amount >= round * NOSE.split.near);

function groupBy(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(key(row))) groups.set(key(row), []);
    groups.get(key(row)).push(row);
  }
  return groups;
}
