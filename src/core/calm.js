// Причины для спокойных операций. Низкая оценка тоже должна быть понятна человеку.
import { money, times } from './words.js';
import { usualAmount } from './ledger.js';
import { NOSE } from './nose.js';

export function calmReasons(row, book, met) {
  const reasons = [];
  const usual = usualAmount(book.get(row.from), row);
  const large = row.amount >= book.scaled(NOSE.small.bigAmount);

  if (usual && row.amount > usual * 2) {
    reasons.push(
      `Сумма в ${times(row.amount / usual)} выше обычной, но ${large ? 'для тревоги этого мало' : 'сама по себе небольшая'}`);
  } else if (usual) {
    reasons.push(
      `Сумма ${row.amount > usual ? 'близка к обычной' : 'не выше обычной'}: ${money(row.amount)}, а чаще всего около ${money(usual)}`);
  } else if (!large) reasons.push(`Небольшая сумма, ${money(row.amount)}`);
  else reasons.push(`Сумму ${money(row.amount)} сравнить не с чем: у счёта почти нет переводов`);

  if (book.get(row.to).shop) reasons.push('Получатель похож на магазин: ему платят много разных людей');
  else if (met) reasons.push('Этому получателю платили и раньше');
  return reasons.map(text => ({ sign: 'calm', weight: 0, text }));
}
