// Мелкие странности. Одна такая ничего не значит, поэтому веса маленькие:
// они только добавляют уверенности, когда рядом есть признак посильнее.
import { money, plural, times } from '../words.js';
import { between, groupBy, total } from '../ledger.js';
import { CALM, NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'small', name: 'Мелкие странности', own: false, weight: NOSE.small.firstTime,
      about: 'Новый счёт с крупной суммой, крупная сумма через банкомат, первый перевод новому человеку, перевод ночью, '
        + 'несколько выплат одному человеку в одной зарплате.',
    },
  ],

  find(book, report, alibi) {
    const { newAccountDays, newAccount, cash, firstTime } = NOSE.small, bigAmount = book.scaled(NOSE.small.bigAmount);
    extraWages(book, report, alibi);
    const met = new Set();
    for (const row of book.rows) {
      const pair = `${row.from}\n${row.to}`, isFirst = !met.has(pair);
      met.add(pair);
      if (alibi.has(row.id)) continue;
      const big = row.amount >= bigAmount;
      if (big && row.age !== null && row.age < newAccountDays) {
        report.note(row, 'new', newAccount,
          `Счёту всего ${plural(row.age, 'день', 'дня', 'дней')}, а сумма уже ${money(row.amount)}`);
      }
      if (big && row.channel === 'atm') report.note(row, 'cash', cash, 'Крупная сумма ушла через банкомат');
      if (isFirst && report.reasons.has(row.id))
        report.note(row, 'first', firstTime, 'Первый в файле перевод этому получателю');
    }
  },
};

/**
 * Зарплату платят один раз. Если вместе со всеми кому-то заплатили трижды, это стоит проверить: возможно, такого
 * работника нет.
 */
function extraWages(book, report, alibi) {
  const { period, extra } = CALM.salary;
  for (const { out } of book.accounts.values()) {
    const wages = out.filter(row => alibi.get(row.id)?.kind === 'salary');
    for (const [first, last] of paydays(wages, period)) {
      const near = between(out, first - period - 1, last + period).filter(row => !alibi.has(row.id));
      for (const rows of groupBy(near, row => row.to).values()) {
        if (rows.length < extra) continue;
        const text = `Вместе с зарплатой этому человеку заплатили ${times(rows.length)}, всего ${money(total(rows))}`;
        for (const row of rows) report.note(row, 'wages', NOSE.small.extraWages, text);
      }
    }
  }
}

/** Когда платили зарплату: начало и конец каждой выплаты. */
function paydays(wages, period) {
  const days = [];
  for (const { time } of wages) {
    if (days.length && time - days.at(-1)[1] <= period) days.at(-1)[1] = time; else days.push([time, time]);
  }
  return days;
}
