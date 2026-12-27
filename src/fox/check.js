// Честная проверка: сравниваем оценки пса с правильными ответами и показываем его ошибки.
import { analyze } from '../core/analyze.js';
import { SUSPICIOUS } from '../core/score.js';
import { Town } from './town.js';

/** truth: номер операции → вид схемы. traps: переводы, которые только похожи на мошенничество. */
export function compare(rows, truth, traps = new Map()) {
  const result = { count: rows.length, hidden: 0, found: 0, kinds: {}, missed: [], extra: [] };
  for (const row of rows) {
    const kind = truth.get(row.id), alarm = row.risk.score >= SUSPICIOUS;
    if (kind) {
      const line = (result.kinds[kind] ??= { all: 0, found: 0 });
      line.all++;
      result.hidden++;
      if (alarm) { line.found++; result.found++; } else result.missed.push({ row, kind });
    } else if (alarm) result.extra.push({ row, kind: traps.get(row.id) ?? 'обычный перевод' });
  }
  return result;
}

/** Сверяем с ответами человека. Каких операций в ответах нет, про те ничего не говорим. */
export function compareOwn(all, { truth, known, error }) {
  if (error) return { problem: error };
  const rows = all.filter(row => known.has(row.id));
  return rows.length
    ? { ...compare(rows, truth), unknown: known.size - rows.length }
    : { problem: 'Номера операций в ответах не совпали ни с одним переводом из открытого файла.' };
}

/** Построить один город и отправить туда пса. */
export function checkTown(seed, options) {
  const town = new Town(seed, options), result = analyze(town.rows);
  return { seed, town, result, ...compare(town.rows, town.truth, town.traps) };
}

/** Сложить проверки многих городов. recall: какую долю нашёл. precision: какая доля тревог была по делу. */
export function addUp(results) {
  const sum = { towns: results.length, count: 0, hidden: 0, found: 0, extra: 0, kinds: {}, traps: {} };
  for (const result of results) {
    for (const key of ['count', 'hidden', 'found']) sum[key] += result[key];
    sum.extra += result.extra.length;
    for (const [kind, line] of Object.entries(result.kinds)) {
      const total = (sum.kinds[kind] ??= { all: 0, found: 0 });
      total.all += line.all;
      total.found += line.found;
    }
    for (const { kind } of result.extra) sum.traps[kind] = (sum.traps[kind] ?? 0) + 1;
  }
  sum.recall = sum.found / (sum.hidden || 1);
  sum.precision = sum.found / (sum.found + sum.extra || 1);
  return sum;
}
