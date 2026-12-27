// Книга счетов: кто кому платил, какая сумма для счёта обычная, где магазины, а где люди.
import { DAY } from './words.js';
import { CALM, NOSE } from './nose.js';

const LARGE = 0.75; // заметная сумма больше трёх четвертей переводов

export function buildLedger(rows) {
  const accounts = new Map();
  const open = id => {
    if (!accounts.has(id))
      accounts.set(id, { id, in: [], out: [], age: null, shop: false, hub: false, once: false, sorted: null });
    return accounts.get(id);
  };
  for (const row of rows) {
    const sender = open(row.from);
    sender.out.push(row);
    sender.age = row.age ?? sender.age; // строки идут по времени, поэтому остаётся последний известный возраст
    open(row.to).in.push(row);
  }

  const span = rows.length ? (rows.at(-1).time - rows[0].time) / DAY : 0;
  for (const account of accounts.values()) {
    account.once = comeOnce(account);
    account.shop = looksLikeShop(account, span) || looksLikeTrade(account);
    account.hub = looksLikeHub(account);
  }

  const toPeople = row => !accounts.get(row.to).shop;
  const personal = rows.filter(toPeople).map(row => row.amount).sort((a, b) => a - b), scale = scaleOf(personal);
  return {
    rows, accounts, scale,
    typicalLarge: personal[Math.floor(personal.length * LARGE)] ?? 0, // заметная сумма для этого файла
    /** То же без переводов этого счёта: в небольшом файле его крупные суммы подняли бы планку сами себе. */
    largeWithout: id => largeWithout(personal, accounts.get(id).out.filter(toPeople).map(row => row.amount)),
    scaled: limit => limit * scale, // граница в тенге для этого файла
    get: id => accounts.get(id),
  };
}

/**
 * Заметная сумма, если вынуть из общего списка суммы own. Сам список не пересобираем: в большом файле это
 * очень долго.
 */
function largeWithout(personal, own) {
  let place = Math.floor((personal.length - own.length) * LARGE), same = 0;
  own.sort((a, b) => a - b).forEach((amount, i) => {
    same = amount === own[i - 1] ? same + 1 : 0;
    if (lowerBound(personal, amount, value => value) + same <= place) place++;
  });
  return personal[place] ?? 0;
}

/**
 * На сколько умножить границы в тенге, если суммы в файле заметно меньше обычных: 1, 0,5, 0,2, 0,1 и так далее.
 * Шаги крупные, поэтому границы остаются круглыми, а на обычном файле не двигаются совсем.
 */
function scaleOf(sorted) {
  if (sorted.length < NOSE.scale.enough) return 1;
  const ratio = sorted[sorted.length >> 1] / NOSE.scale.usual, power = 10 ** Math.floor(Math.log10(ratio));
  const away = step => Math.abs(Math.log(ratio / step));
  return Math.min(1,
    [1, 2, 5, 10].map(step => step * power).reduce((best, step) => (away(step) < away(best) ? step : best)));
}

/** Магазин сам не отправляет, а платят ему много разных людей в разные дни. */
function looksLikeShop(account, span) {
  const { payers: enough, days: [least, most], share } = CALM.shop;
  if (account.out.length || account.in.length < enough) return false;
  const payers = new Set(account.in.map(row => row.from)).size;
  const days = new Set(account.in.map(row => Math.floor(row.time / DAY))).size;
  return payers >= enough && days >= Math.max(least, Math.min(most, span * share));
}

/**
 * Торговая точка с расходами: поставщик, аренда, зарплаты. Платят ей почти каждый день, покупатели возвращаются, а
 * выручка сразу не уходит.
 */
function looksLikeTrade({ in: income, out, once }) {
  const { payers: enough, days: least, often, left, calm, back } = CALM.trade;
  if (income.length < enough || !out.length || once) return false;
  const payers = new Set(income.map(row => row.from)), came = byDay(income), gone = byDay(out);
  const life = dayOf(income.at(-1)) - dayOf(income[0]) + 1;
  if (payers.size < enough || came.size < Math.max(least, life * often)) return false;
  const quiet = [...came].filter(([day, sum]) => (gone.get(day) ?? 0) < sum * left).length;
  const returned = new Set(out.map(row => row.to).filter(id => payers.has(id))).size;
  return quiet >= came.size * calm && returned <= payers.size * back;
}

const dayOf = row => Math.floor(row.time / DAY);
/** Платит много людей, и почти никто не вернулся в другой день. К продавцу часть покупателей приходит снова. */
function comeOnce({ in: income }) {
  const first = new Map(), loyal = new Set(), { payers, again } = CALM.trade;
  for (const row of income) {
    if (!first.has(row.from)) first.set(row.from, dayOf(row));
    else if (first.get(row.from) !== dayOf(row)) loyal.add(row.from);
  }
  return first.size >= payers && loyal.size < first.size * again;
}
function byDay(rows) {
  const days = new Map();
  for (const row of rows) days.set(dayOf(row), (days.get(dayOf(row)) ?? 0) + row.amount);
  return days;
}

/** Кому счёт платит не первый день: работник, поставщик, родственник. least: сколько времени должно пройти. */
export function regularsOf({ out }, least = DAY) {
  const first = new Map(), regulars = new Set();
  for (const { to, time } of out) {
    if (!first.has(to)) first.set(to, time);
    else if (time - first.get(to) >= least) regulars.add(to);
  }
  return regulars;
}

/** Касса организации: сотни переводов за день. Там нельзя сказать, что ушли те же самые деньги, которые пришли. */
function looksLikeHub({ out }) {
  if (out.length < CALM.hub.transfers) return false;
  let most = 0;
  eachWindow(out, DAY, [], (start, end) => { most = Math.max(most, end - start); });
  return most >= CALM.hub.transfers;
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

/**
 * Строки списка со временем в промежутке (after, until]. Список уже отсортирован по времени.
 * Чтобы взять и саму минуту after, передают after - 1: время в файле бывает без секунд, и что было раньше, оно
 * не говорит.
 */
export const between = (list, after, until) => list.slice(...range(list, after, until));

/** То же самое, но только номера: первая строка и та, что после последней. */
export function range(list, after, until) {
  return [lowerBound(list, after + 1, row => row.time), lowerBound(list, until + 1, row => row.time)];
}

/** Номер первого элемента, у которого key не меньше target. Список отсортирован по key. */
export function lowerBound(list, target, key) {
  let low = 0, high = list.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (key(list[middle]) < target) low = middle + 1; else high = middle;
  }
  return low;
}

/**
 * Двигаем по списку окно длиной period и для каждой операции смотрим, что было сразу после неё.
 * visit(start, end, ...counts): в окне строки с номерами от start до end, counts это сколько в нём разных значений
 * у каждого из keys.
 * Если visit вернул номер, окно сразу переезжает туда. Список проходим один раз, поэтому большой файл не тормозит.
 */
export function eachWindow(list, period, keys, visit) {
  const seen = keys.map(() => new Map());
  let start = 0, end = 0;
  while (start < list.length) {
    for (; end < list.length && list[end].time <= list[start].time + period; end++) {
      keys.forEach((key, k) => seen[k].set(list[end][key], (seen[k].get(list[end][key]) ?? 0) + 1));
    }
    const next = visit(start, end, ...seen.map(map => map.size)) ?? start + 1;
    for (; start < next; start++) {
      if (start >= end) continue;
      keys.forEach((key, k) => {
        const value = list[start][key], left = seen[k].get(value) - 1;
        if (left) seen[k].set(value, left); else seen[k].delete(value);
      });
    }
    end = Math.max(end, start);
  }
}

/** Первые переводы подряд, которые помещаются в эту сумму. Дальше со счёта уходят уже другие деньги. */
export function fitting(rows, sum) {
  let left = sum;
  const extra = rows.findIndex(row => { left -= row.amount; return left < 0; });
  return extra < 0 ? rows : rows.slice(0, extra);
}

/** Раскладываем список по ключу. Своя, потому что Map.groupBy есть не во всех браузерах. */
export function groupBy(list, key) {
  const groups = new Map();
  for (const item of list) {
    if (!groups.has(key(item))) groups.set(key(item), []);
    groups.get(key(item)).push(item);
  }
  return groups;
}

/** Сколько раз в списке встретилось каждое значение: «кому → сколько переводов». */
export function countBy(list, key) {
  const counts = new Map();
  for (const item of list) counts.set(item[key], (counts.get(item[key]) ?? 0) + 1);
  return counts;
}

/**
 * По этой строчке узнаём тот же самый перевод. Одного номера мало: в новом файле с него могли начать другой день,
 * а сумму исправить.
 */
export const printOf = ({ id, time, from, to, amount, channel, city, age }) =>
  [id, time, from, to, amount, channel, city, age].join('|');

/** Быстрая сумма любого куска списка: sums(list)(from, to). */
export function sums(list) {
  const upTo = new Float64Array(list.length + 1);
  list.forEach((row, i) => { upTo[i + 1] = upTo[i] + row.amount; });
  return (from, to) => upTo[to] - upTo[from];
}

/** Все переводы счёта. Перевод самому себе есть и в приходе, и в расходе, но это одна операция. */
export const movesOf = account => [...new Set([...account.in, ...account.out])];

export const total = rows => rows.reduce((sum, row) => sum + row.amount, 0);
export const distinct = (rows, key) => new Set(rows.map(row => row[key])).size;
export const highest = (rows, value) => rows.reduce((best, row) => Math.max(best, value(row)), 0);
export const hour = time => new Date(time).getUTCHours();
