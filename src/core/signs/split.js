// Дробление: большую сумму разрезали на куски чуть ниже круглого порога, чтобы не привлекать внимание.
import { money, transfers } from '../words.js';
import { distinct, eachWindow, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'split', name: 'Дробление', own: false, weight: NOSE.split.weight,
      about: 'За двое суток со счёта ушло три и больше перевода чуть ниже круглой суммы: 49\u00a0900 вместо 50\u00a0000. На один счёт или на разные.',
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row);
    for (const account of book.accounts.values()) {
      const near = account.out.filter(row => roundAbove(row.amount) && free(row));
      if (near.length < NOSE.split.count) continue;
      for (const list of Map.groupBy(near, row => row.to).values()) openCases(list, report);
      // Разным людям: здесь порог должен быть один и тот же. Магазины не считаем, цена 49 990 у них обычная
      const rest = near.filter(row => free(row) && !book.get(row.to).shop);
      for (const list of Map.groupBy(rest, row => roundAbove(row.amount)).values()) openCases(list, report);
    }
  },
};

function openCases(list, report) {
  const { count, period, weight } = NOSE.split;
  eachWindow(list, period, [], (start, end) => {
    if (end - start < count) return;
    const batch = list.slice(start, end), where = distinct(batch, 'to') > 1 ? 'на разные счета' : 'на один и тот же счёт';
    const text = `${transfers(batch.length)} чуть ниже круглой суммы ${where}, вместе ${money(total(batch))}`;
    report.open('split', batch);
    for (const row of batch) report.note(row, 'split', weight, text);
    return end;
  });
}

/** Круглая сумма, до которой чуть-чуть не хватило: 49 900 → 50 000. undefined, если до круглой далеко. */
export const roundAbove = amount => NOSE.split.rounds.find(round => amount < round && amount >= round * NOSE.split.near);
