// Дробление: большую сумму разрезали на куски чуть ниже круглого порога, чтобы не привлекать внимание.
import { duration, money, plural, transfers } from '../words.js';
import { between, distinct, eachWindow, groupBy, hour, regularsOf, total } from '../ledger.js';
import { CALM, NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'split', name: 'Дробление', own: false, weight: NOSE.split.weight,
      about: 'За двое суток со счёта ушло три и больше перевода чуть ниже круглой суммы: 49\u00a0900 вместо 50\u00a0000. На один счёт или на разные. '
        + `Или ${NOSE.split.several.count} и больше таких сумм за ${duration(NOSE.split.several.period)} принесли одному человеку несколько людей.`,
    },
  ],

  find(book, report, alibi) {
    const above = row => roundAbove(row.amount, book.scale);
    const isTakings = takingsOf(book);
    // в магазине цена 49 990 обычная
    const free = row => !alibi.has(row.id) && !report.isTaken(row) && !book.get(row.to).shop && !isTakings(row);
    for (const account of book.accounts.values()) {
      const near = account.out.filter(row => above(row) && free(row));
      if (near.length < NOSE.split.count) continue;
      for (const list of groupBy(near, row => row.to).values()) openCases(list, report);
      // Разным людям: здесь порог должен быть один и тот же
      const calm = row => free(row) && !isPayroll(account, row, above);
      for (const list of groupBy(near.filter(calm), above).values()) openCases(list, report);
    }
    // Несколько людей по очереди несут такие суммы одному: каждый по чуть-чуть, а вместе много
    const { several } = NOSE.split;
    for (const account of book.accounts.values()) {
      const near = account.in.filter(row => above(row) && free(row));
      if (near.length < several.count) continue;
      for (const list of groupBy(near, above).values()) openCases(list, report, several);
    }
  },
};

/** Магазин каждый вечер отдаёт выручку хозяину. Сумма там какая вышла, и чуть ниже круглой она бывает случайно. */
function takingsOf(book) {
  const usual = new Map();
  for (const account of book.accounts.values()) {
    if (distinct(account.in, 'from') >= CALM.trade.payers)
      usual.set(account.id, regularsOf(account, NOSE.split.period));
  }
  return row => usual.get(row.from)?.has(row.to);
}

/**
 * Днём подряд заплатили многим, а под одну круглую сумму подошла только меньшая часть. Так платят зарплату, просто счёт
 * открыли недавно: у того, кто дробит, под неё подогнаны почти все переводы.
 */
function isPayroll({ out }, { time, amount }, above) {
  const { workers, period, from, to } = CALM.salary, batch = between(out, time - period, time + period);
  return hour(time) >= from && hour(time) < to && distinct(batch, 'to') >= workers
    && batch.filter(row => above(row) === above({ amount })).length * 2 < batch.length;
}

/** people: если за это время пришло больше разных людей, это уже похоже на обычную цену, а не на дробление. */
function openCases(list, report, { count, period, people = Infinity } = NOSE.split) {
  eachWindow(list, period, ['from'], (start, end, payers) => {
    if (end - start < count || payers > people) return;
    const batch = list.slice(start, end);
    const senders = distinct(batch, 'from');
    const where = distinct(batch, 'to') > 1
      ? 'на разные счета'
      : `на один и тот же счёт${senders > 1 ? ` от ${plural(senders, 'человека', 'человек', 'человек')}` : ''}`;
    const text = `${transfers(batch.length)} чуть ниже круглой суммы ${where}, вместе ${money(total(batch))}`;
    report.open('split', batch);
    for (const row of batch) report.note(row, 'split', NOSE.split.weight, text);
    return end;
  });
}

/** Круглая сумма, до которой чуть-чуть не хватило: 49 900 → 50 000. undefined, если до круглой далеко. */
export const roundAbove = (amount, scale = 1) =>
  NOSE.split.rounds.find(round => amount < round * scale && amount >= round * scale * NOSE.split.near);
