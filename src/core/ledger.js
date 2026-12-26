// Книга счетов: кто кому платил, какая сумма для счёта обычная, где магазины, а где люди.
import { DAY } from './words.js';

const SHOP_PAYERS = 8;

export function buildLedger(rows) {
  const accounts = new Map();
  const open = id => {
    if (!accounts.has(id)) accounts.set(id, { id, in: [], out: [], shop: false, sorted: null });
    return accounts.get(id);
  };
  for (const row of rows) {
    open(row.from).out.push(row);
    open(row.to).in.push(row);
  }

  const span = rows.length ? (rows.at(-1).time - rows[0].time) / DAY : 0;
  for (const account of accounts.values()) account.shop = looksLikeShop(account, span);

  const personal = rows.filter(row => !accounts.get(row.to).shop).map(row => row.amount).sort((a, b) => a - b);
  return { rows, accounts, typicalLarge: personal[Math.floor(personal.length * 0.75)] ?? 0, get: id => accounts.get(id) };
}

/** Магазин сам не отправляет, а платят ему много разных людей в разные дни. */
function looksLikeShop(account, span) {
  if (account.out.length || account.in.length < SHOP_PAYERS) return false;
  const payers = new Set(account.in.map(row => row.from)).size;
  const days = new Set(account.in.map(row => Math.floor(row.time / DAY))).size;
  return payers >= SHOP_PAYERS && days >= Math.max(3, Math.min(7, span * 0.2));
}

/** Обычная сумма счёта без учёта самой операции (медиана остальных). null, если истории мало. */
export function usualAmount(account, row) {
  if (account.out.length < 3) return null;
  account.sorted ??= account.out.map(item => item.amount).sort((a, b) => a - b);
  const others = account.sorted.length - 1;
  const own = lowerBound(account.sorted, row.amount, value => value);
  const at = i => account.sorted[i < own ? i : i + 1];
  const middle = others >> 1;
  return others % 2 ? at(middle) : (at(middle - 1) + at(middle)) / 2;
}

/** Строки списка со временем в промежутке (after, until]. Список уже отсортирован по времени. */
export function between(list, after, until) {
  const from = lowerBound(list, after + 1, row => row.time);
  const to = lowerBound(list, until + 1, row => row.time);
  return list.slice(from, to);
}

function lowerBound(list, target, key) {
  let low = 0, high = list.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (key(list[middle]) < target) low = middle + 1; else high = middle;
  }
  return low;
}

export const total = rows => rows.reduce((sum, row) => sum + row.amount, 0);
export const distinct = (rows, key) => new Set(rows.map(row => row[key])).size;
export const hour = time => new Date(time).getUTCHours();
