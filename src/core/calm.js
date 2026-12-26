// Причины для спокойных операций. Низкая оценка тоже должна быть понятна человеку.
import { money, times } from './words.js';
import { usualAmount } from './ledger.js';

export function calmReasons(row, book, met) {
  const reasons = [];
  const account = book.get(row.from);
  const usual = usualAmount(account, row);

  if (usual && row.amount > usual * 2) reasons.push(`Сумма в ${times(row.amount / usual)} выше обычной, но сама по себе небольшая`);
  else if (usual) reasons.push(`Обычная сумма для этого счёта: ${money(row.amount)}`);
  else reasons.push(`Небольшая сумма, ${money(row.amount)}`);

  if (book.get(row.to).shop) reasons.push('Получатель похож на магазин: ему платят много разных людей');
  else if (met) reasons.push('Этому получателю платили и раньше');
  return reasons.map(text => ({ sign: 'calm', weight: 0, text }));
}
