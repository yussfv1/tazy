// СВОЙ ПРИЗНАК. Под копирку: разные люди повторяют одни и те же платежи, шаг за шагом, и суммы растут.
// Так проверяют украденные карты: сначала списывают копейки, потом больше. И так тянут «предоплату», которая
// всё растёт.
import { money, people } from '../words.js';
import { distinct } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'copy', name: 'Под копирку', own: true, weight: NOSE.copy.weight,
      about: 'Разные люди сделали одни и те же платежи: тем же получателям, на те же суммы, в том же порядке, и каждая следующая сумма хотя бы вдвое больше.',
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row), pairs = findPairs(book, free), found = [];
    for (const [first, nexts] of pairs) {
      for (const [second, payers] of nexts) {
        if (payers.size < NOSE.copy.people) continue;
        const tests = cardTests([...payers.values()]);
        if (tests.length) found.push(tests);
        else found.push(...prepayments(first, second, payers, pairs, book));
      }
    }
    for (const rows of joinShared(found)) {
      report.open('copy', rows);
      const text = `${people(distinct(rows, 'from'))} сделали одни и те же платежи: ${steps(rows)}`;
      for (const row of rows) report.note(row, 'copy', NOSE.copy.weight, text);
    }
  },
};

/** «сначала 40 ₸, потом 500 ₸»: шаги у всех одинаковые, поэтому берём их у первого человека. */
export function steps(rows) {
  const [first, ...rest] = rows.filter(row => row.from === rows[0].from).map(row => money(row.amount));
  return `сначала ${first}${rest.map(sum => `, потом ${sum}`).join('')}`;
}

const stepOf = row => `${row.to}\n${row.amount}`;

/** Кто после платежа first сделал платёж second, хотя бы вдвое больше: first → second → счёт → два перевода. */
function findPairs(book, free) {
  const pairs = new Map();
  for (const account of book.accounts.values()) {
    if (account.shop || account.hub) continue;
    const own = account.out.filter(free);
    own.forEach((row, i) => {
      for (const next of own.slice(i + 1, i + 1 + NOSE.copy.near)) {
        if (next.time - row.time > NOSE.copy.pause) break;
        if (next.amount < row.amount * NOSE.copy.ratio) continue;
        if (!pairs.has(stepOf(row))) pairs.set(stepOf(row), new Map());
        const nexts = pairs.get(stepOf(row));
        if (!nexts.has(stepOf(next))) nexts.set(stepOf(next), new Map());
        const payers = nexts.get(stepOf(next));
        if (!payers.has(account.id)) payers.set(account.id, [row, next]);
      }
    });
  }
  return pairs;
}

/** Проба карт: одно и то же место, на каждую карту два списания за несколько минут, и все карты друг за другом. */
function cardTests(couples) {
  const { quick, cards, burst } = NOSE.copy;
  const fast = couples.filter(([a, b]) =>
    a.channel === 'card' && b.channel === 'card' && a.to === b.to && b.time - a.time <= quick)
    .sort(([a], [b]) => a.time - b.time);
  return fast.length >= cards && fast.at(-1)[0].time - fast[0][0].time <= burst ? fast.flat() : [];
}

/** Растущая предоплата: у тех же людей был и третий такой же платёж. Магазины с одинаковыми ценами не считаем. */
function prepayments(first, second, payers, pairs, book) {
  return [...pairs.get(second) ?? []].flatMap(([third, others]) => {
    const caught = [...payers.keys()].filter(id => others.has(id));
    const rows = caught.flatMap(id => [...payers.get(id), others.get(id)[1]]);
    return caught.length >= NOSE.copy.people && rows.every(row => !book.get(row.to).shop) ? [rows] : [];
  });
}

/** Четыре шага найдутся как две тройки: складываем вместе находки, у которых есть общие переводы. */
function joinShared(found) {
  const setOf = new Map();
  for (const rows of found) {
    const joined = new Set(rows);
    for (const row of rows) for (const other of setOf.get(row) ?? []) joined.add(other);
    for (const row of joined) setOf.set(row, joined);
  }
  return [...new Set(setOf.values())].map(rows => [...rows].sort((a, b) => a.time - b.time));
}
