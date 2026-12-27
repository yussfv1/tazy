// Переводы без своих номеров. В обычных таблицах номера операции часто нет, и пёс зовёт перевод по строке: «№12».
// Новые переводы иногда дописывают сверху, и строки сдвигаются. Поэтому знакомый перевод узнаём по всему остальному.
import { printOf } from './ledger.js';

export const isUnnamed = absent => absent.includes('transaction_id');

/** По отпечатку на перевод, номер в него не входит. Два одинаковых перевода в одной таблице это два перевода. */
export function printsOf(rows) {
  const seen = new Map();
  return rows.map(row => {
    const print = printOf({ ...row, id: '' }), count = (seen.get(print) ?? 0) + 1;
    seen.set(print, count);
    return `${print}|${count}`;
  });
}

/** Таблицу прочитали заново: знакомым переводам возвращаем прежние номера, а новым даём свободные. */
export function keepIds(rows, old) {
  const before = printsOf(old), ids = new Map(old.map((row, i) => [before[i], row.id])), taken = new Set(ids.values());
  let last = rows.length + 1; // первая строка в файле это шапка
  const free = () => { do last++; while (taken.has(`№${last}`)); return `№${last}`; };
  return printsOf(rows).map((print, i) => {
    const id = ids.get(print) ?? (taken.has(rows[i].id) ? free() : rows[i].id);
    taken.add(id);
    return { ...rows[i], id };
  });
}
