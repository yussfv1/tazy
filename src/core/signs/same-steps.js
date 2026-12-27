// Четыре способа, которыми разные люди повторяют одни и те же шаги. Каждый возвращает списки переводов.
import { between, distinct, eachWindow, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';
import { goneAfter } from './gone.js';

/** Шаг это получатель вместе с суммой: у двух людей он один и тот же, если совпало и то и другое. */
const stepOf = row => `${row.to}\n${row.amount}`;

/** Проба карт: одно и то же место, на каждую карту два списания за несколько минут, и все карты друг за другом. */
export function findCardTests(book, free) {
  const { quick, cards, burst } = NOSE.copy, found = [];
  for (const { payers } of growing(book, free)) {
    const fast = [...payers.values()].filter(([a, b]) =>
      a.channel === 'card' && b.channel === 'card' && a.to === b.to && b.time - a.time <= quick)
      .sort(([a], [b]) => a.time - b.time);
    if (fast.length >= cards && fast.at(-1)[0].time - fast[0][0].time <= burst) found.push(fast.flat());
  }
  return found;
}

/**
 * Растущая предоплата: трое прошли одинаковые три шага, и каждый раз сумма хотя бы вдвое больше.
 * Если шагов два, нужны пять человек и два разных счёта: иначе это может быть обычный прейскурант.
 */
export function findPrepayments(book, free) {
  const pairs = growing(book, free).filter(({ first, second }) =>
    [first, second].every(({ to }) => !book.get(to).shop));
  const after = groupBy(pairs, ({ first }) => stepOf(first)), found = [];
  for (const { first, second, payers } of pairs) {
    if (first.to !== second.to && payers.size >= NOSE.copy.crowd) found.push([...payers.values()].flat());
    for (const { payers: others } of after.get(stepOf(second)) ?? []) {
      // третий шаг должен идти после второго, а не когда угодно
      const caught = [...payers.keys()].filter(id => others.has(id) && others.get(id)[1].time > payers.get(id)[1].time);
      if (caught.length < NOSE.copy.people) continue;
      found.push(caught.flatMap(id => [...payers.get(id), others.get(id)[1]]));
    }
  }
  return found;
}

/**
 * Кто после платежа first сделал платёж second, хотя бы вдвое больше: { first, second, payers: счёт → два
 * перевода }
 */
function growing(book, free) {
  const pairs = new Map();
  for (const account of book.accounts.values()) {
    if (account.shop || account.hub) continue;
    const own = account.out.filter(free);
    own.forEach((row, i) => {
      for (const next of own.slice(i + 1, i + 1 + NOSE.copy.near)) {
        if (next.time - row.time > NOSE.copy.pause) break;
        if (next.amount < row.amount * NOSE.copy.ratio) continue;
        const key = `${stepOf(row)}\n${stepOf(next)}`;
        if (!pairs.has(key)) pairs.set(key, { first: row, second: next, payers: new Map() });
        const { payers } = pairs.get(key);
        if (!payers.has(account.id)) payers.set(account.id, [row, next]);
      }
    });
  }
  return [...pairs.values()].filter(({ payers }) => payers.size >= NOSE.copy.people);
}

/** Один список счетов на троих: разные люди заплатили тем же трём или больше получателям те же неровные суммы. */
export function findSameBills(book, free) {
  const { people, bills, pause } = NOSE.copy, own = new Map(), found = [];
  for (const rows of groupBy(book.rows.filter(row => free(row) && !book.get(row.to).shop), stepOf).values()) {
    if (distinct(rows, 'from') < people) continue;
    for (const row of rows) own.set(row.from, [...own.get(row.from) ?? [], row]);
  }
  for (const [, mine] of own) {
    eachWindow(mine.sort((a, b) => a.time - b.time), pause, ['to', 'amount'], (start, end, places, sums) => {
      if (Math.min(places, sums) < bills) return;
      const list = mine.slice(start, end), wanted = new Set(list.map(stepOf));
      const same = [...own.values()].map(rows => rows.filter(row => wanted.has(stepOf(row))))
        .filter(rows => Math.min(distinct(rows, 'to'), distinct(rows, 'amount')) >= bills);
      if (same.length >= people) found.push(same.flat());
      return end;
    });
  }
  return found;
}

/**
 * Проба перед списанием: трое и больше отправили на один счёт мелочь, а вскоре сумму в сто и больше раз крупнее.
 * Хватит и двоих, если оба в те же часы платили ещё и другому общему счёту.
 */
export function findProbes(book, free) {
  const { people, near, probe } = NOSE.copy, found = [];
  for (const account of book.accounts.values()) {
    if (account.shop || account.hub) continue;
    const tries = [...groupBy(account.in.filter(free), row => row.from).values()].flatMap(rows => {
      const at = rows.findIndex((row, i) => row.amount <= probe.small
        && rows.slice(i + 1, i + near).some(next => isDrain(row, next)));
      if (at < 0) return [];
      const [first] = rows.slice(at), large = rows.slice(at + 1).filter(next => isDrain(first, next));
      return [{ time: first.time, from: first.from, rows: [first, ...large] }];
    });
    eachWindow(tries.sort((a, b) => a.time - b.time), probe.period, ['from'], (start, end, victims) => {
      if (victims < 2) return;
      const caught = tries.slice(start, end), rows = caught.flatMap(item => item.rows).sort((a, b) => a.time - b.time);
      const also = alsoPaid(caught, account.id, book, free);
      if (victims < people && !also.length) return;
      if (total(rows) >= book.scaled(NOSE.amount.minAmount))
        found.push([...rows, ...also, ...goneAfter(account, rows, free)]);
      return end;
    });
  }
  return found;
}

/** Крупные переводы тех же людей в те же часы на другой счёт, если на него платила хотя бы половина из них. */
function alsoPaid(caught, hub, book, free) {
  const { probe } = NOSE.copy, victims = new Set(caught.map(({ from }) => from)).size;
  const near = caught.flatMap(
    ({ from, rows: [first] }) => between(book.get(from).out, first.time, first.time + probe.wait)
    .filter(row =>
      row.to !== hub && !book.get(row.to).shop && !book.get(row.to).hub && isDrain(first, row) && free(row)));
  return [...groupBy(new Set(near), row => row.to).values()]
    .filter(rows => distinct(rows, 'from') >= Math.max(2, victims / 2)).flat();
}

const isDrain = (first, next) => next.amount >= first.amount * NOSE.copy.probe.ratio
  && next.time - first.time <= NOSE.copy.probe.wait;
