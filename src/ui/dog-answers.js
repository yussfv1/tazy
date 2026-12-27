// Связь окошка пса с приложением: что ответить на вставленный текст и о чём сейчас говорит окошко.
import { sniff } from '../dog/sniff.js';
import { app, find } from './state.js';

/** Человек вставил текст. Отвечаем только про номера из открытого файла. */
export function answer(text) {
  const { accounts, rows, strangers } = sniff(text, app.result), [row] = rows;
  if (rows.length === 1 && accounts.every(id => id === row.from || id === row.to)) return { kind: 'row', id: row.id };
  const ids = [...new Set([...accounts, ...rows.flatMap(item => [item.from, item.to])])];
  if (ids.length > 1) return { kind: 'seen', ids, pasted: true };
  if (ids.length) return { kind: 'account', id: ids[0] };
  // чужой текст на экран не выводим: вдруг человек случайно вставил пароль
  return { kind: 'missing', text: strangers[0] ?? null };
}

/** Состояние окошка → дело, перевод или счёт в приложении: { type, id } */
export function target(view) {
  if (view.kind !== 'alarm') return { type: view.kind, id: view.id };
  const ids = new Set(view.alarm.item.rows.map(row => row.id)), { row } = view.alarm;
  const item = app.result.cases.find(({ rows }) => rows.some(({ id }) => ids.has(id)));
  if (item) return { type: 'case', id: item.number };
  return find({ type: 'row', id: row.id }) ? { type: 'row', id: row.id } : { type: 'account', id: row.from };
}
