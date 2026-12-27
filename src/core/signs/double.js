// СВОЙ ПРИЗНАК. Дубль: ту же сумму сразу платят второй раз, но уже другому, и этот другой всё время один и тот же.
// Так бывает внутри фирмы: в ведомость вписали несуществующих людей, а возврат покупателю провели дважды.
import { duration, money, times } from '../words.js';
import { between, distinct, eachWindow, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'double', name: 'Дубль', own: true, weight: NOSE.double.weight,
      about: 'Со счёта платят разным людям, а потом те же самые суммы ещё раз уходят на один и тот же счёт: '
        + `три и больше разных сумм, каждая не позже чем через ${duration(NOSE.double.wait)} после первой. `
        + `Или так списали у ${NOSE.double.crowd.people} и больше людей.`,
    },
  ],

  find(book, report, alibi) {
    const { count, period, crowd } = NOSE.double;
    for (const account of book.accounts.values()) {
      if (account.out.length < count * 2) continue;
      for (const [to, rows] of groupBy(account.out, row => row.to)) {
        if (to !== account.id && rows.length >= count && !book.get(to).shop)
          openCases(copiesOf(account, rows, NOSE.double.wait), period, 1, book, report, alibi);
      }
    }
    // Тот же обман с другой стороны: у разных людей сумму покупки тут же списывают ещё раз, и всегда на один счёт
    for (const { id, in: all } of book.accounts.values()) {
      const income = all.filter(({ from }) => from !== id);
      if (distinct(income, 'from') < crowd.people) continue;
      const copies = [...groupBy(income, row => row.from)]
        .flatMap(([from, rows]) => copiesOf(book.get(from), rows, crowd.wait)).sort((a, b) => a.time - b.time);
      openCases(copies, crowd.period, crowd.people, book, report, alibi);
    }
  },
};

function openCases(copies, period, people, book, report, alibi) {
  const { count, weight } = NOSE.double, minTotal = book.scaled(NOSE.double.minTotal);
  const own = copies.filter(row => !report.isTaken(row));
  eachWindow(own, period, ['amount', 'from'], (start, end, sums, senders) => {
    const batch = own.slice(start, end);
    if (sums < count || senders < people || total(batch) < minTotal) return;
    const refunds = batch.map(row => refundBefore(row, book, report)).filter(Boolean);
    report.open('double', [...batch, ...refunds.flat()], { again: batch });
    const text = `На этот счёт ${times(batch.length)} ушла та же сумма, что незадолго до этого ушла кому-то другому, `
      + `вместе ${money(total(batch))}`;
    for (const row of batch) {
      alibi.delete(row.id); // платёж провели вместе с зарплатой, но зарплатой он не был
      report.note(row, 'double', weight, text);
    }
    for (const [paid, back] of refunds) {
      alibi.delete(paid.id);
      report.note(paid, 'double', weight, `За эту покупку деньги вернули дважды: покупателю и на счёт ${batch[0].to}`);
      report.note(back, 'double', weight,
        `Покупателю вернули деньги, а вскоре ту же сумму отправили ещё раз, на счёт ${batch[0].to}`);
    }
    return end;
  });
}

/**
 * Двойной возврат: покупатель заплатил, ему вернули ровно столько же, а потом эту сумму вернули ещё раз, уже
 * не ему.
 */
function refundBefore(copy, book, report) {
  const shop = book.get(copy.from), { wait, memory } = NOSE.double, free = row => !report.isTaken(row);
  for (const back of between(shop.out, copy.time - wait - 1, copy.time).reverse()) {
    if (back.amount !== copy.amount || back.to === copy.to || !free(back)) continue;
    const paid = between(shop.in, back.time - memory, back.time)
      .findLast(row => row.from === back.to && row.amount === back.amount && free(row));
    if (paid) return [paid, back];
  }
  return null;
}

/** Переводы, у которых есть двойник: ровно та же сумма незадолго до этого ушла с того же счёта другому человеку. */
function copiesOf(account, rows, wait) {
  const used = new Set();
  return rows.filter(row => {
    const first = between(account.out, row.time - wait - 1, row.time)
      .findLast(other =>
        other.amount === row.amount && other.to !== row.to && other.to !== other.from && !used.has(other.id));
    if (first) used.add(first.id);
    return first;
  });
}
