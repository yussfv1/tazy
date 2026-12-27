// Мелкие странности. Одна такая ничего не значит, поэтому веса маленькие:
// они только добавляют уверенности, когда рядом есть признак посильнее.
import { money, plural } from '../words.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'small', name: 'Мелкие странности', own: false, weight: NOSE.small.firstTime,
      about: 'Новый счёт с крупной суммой, крупная сумма через банкомат, первый перевод новому человеку, перевод ночью.',
    },
  ],

  find(book, report, alibi) {
    const { newAccountDays, newAccount, cash, firstTime } = NOSE.small, bigAmount = book.scaled(NOSE.small.bigAmount);
    const met = new Set();
    for (const row of book.rows) {
      const pair = `${row.from}>${row.to}`, isFirst = !met.has(pair);
      met.add(pair);
      if (alibi.has(row.id)) continue;
      const big = row.amount >= bigAmount;
      if (big && row.age !== null && row.age < newAccountDays) {
        report.note(row, 'new', newAccount, `Счёту всего ${plural(row.age, 'день', 'дня', 'дней')}, а сумма уже ${money(row.amount)}`);
      }
      if (big && row.channel === 'atm') report.note(row, 'cash', cash, 'Крупная сумма ушла через банкомат');
      if (isFirst && report.reasons.has(row.id)) report.note(row, 'first', firstTime, 'Первый в файле перевод этому получателю');
    }
  },
};
