// Таблицы, которые можно скачать.
import { COLUMNS } from './csv.js';
import { stamp } from './words.js';

const byId = (a, b) => (a.id < b.id ? -1 : 1);
const table = lines => `${lines.join('\n')}\n`;
/** Запятая в номере или в городе не должна сломать колонки. */
const line = cells => cells.map(cell => (/[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell)).join(',');

/** results.csv для жюри: ровно две колонки, оценки те же, что на экране. */
export const resultsCsv = rows =>
  table(['transaction_id,risk_score', ...[...rows].sort(byId).map(row => line([row.id, row.risk.score]))]);

/** Доли секунды пишем, только если они есть: иначе два быстрых перевода поменяются местами. */
const exact = time => (time % 1000 ? new Date(time).toISOString().slice(0, 23).replace('T', ' ') : stamp(time));

/** Переводы в том же виде, в каком их присылает банк. */
export const transfersCsv = rows => table([
  COLUMNS.map(column => column.key).join(','),
  ...rows.map(row => line([row.id, exact(row.time), row.from, row.to, row.amount, row.channel, row.city, row.age])),
]);

/** Правильные ответы для выдуманного города: номер операции и схема. Пусто, если перевод обычный. */
export const answersCsv = (rows, truth) =>
  table(['transaction_id,scheme', ...[...rows].sort(byId).map(row => line([row.id, truth.get(row.id) ?? '']))]);
