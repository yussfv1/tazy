// Таблицы, которые можно скачать.
import { COLUMNS } from './csv.js';
import { stamp } from './words.js';

const byId = (a, b) => (a.id < b.id ? -1 : 1);
const table = lines => `${lines.join('\n')}\n`;

/** results.csv для жюри: ровно две колонки, оценки те же, что на экране. */
export const resultsCsv = rows =>
  table(['transaction_id,risk_score', ...[...rows].sort(byId).map(row => `${row.id},${row.risk.score}`)]);

/** Переводы в том же виде, в каком их присылает банк. */
export const transfersCsv = rows => table([
  COLUMNS.map(column => column.key).join(','),
  ...rows.map(row => [row.id, stamp(row.time), row.from, row.to, row.amount, row.channel, row.city, row.age].join(',')),
]);

/** Правильные ответы для выдуманного города: номер операции и схема. Пусто, если перевод обычный. */
export const answersCsv = (rows, truth) =>
  table(['transaction_id,scheme', ...[...rows].sort(byId).map(row => `${row.id},${truth.get(row.id) ?? ''}`)]);
