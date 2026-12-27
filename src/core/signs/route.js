// Второй вид «Тропы»: длинная дорога. Двое или больше прошли по трём и больше одинаковым счетам в одном и том же
// порядке, и каждый раз отправляли больше. Так человека ведёт по шагам «служба безопасности» или «работодатель».
import { money, people } from '../words.js';
import { between, distinct, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';

/** Длинная дорога. А ещё те, кто прошёл по счетам уже найденной «Стаи» или «Тропы», но в другой день. */
export default {
  finds: [],
  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row);
    for (const { walkers, stops, rows } of findRoutes(book, free)) {
      if (rows.some(row => !free(row))) continue;
      report.open('path', rows, { stops, walkers });
      const text = `${people(walkers.length)} прошли по одним и тем же счетам в одном порядке, и каждый раз отправляли больше: `
        + `всего ${money(total(rows.filter(row => walkers.includes(row.from))))}`;
      for (const row of rows) report.note(row, 'path', NOSE.path.weight, text);
    }
    for (const item of report.cases) for (const { walker, rows } of findLate(item, book, free)) {
      report.extend(item, rows);
      item.walkers?.push(walker);
      for (const row of rows)
        report.note(row, 'path', NOSE.path.weight,
          'Ещё один человек прошёл по тем же счетам и в том же порядке, что и другие в этом деле');
    }
  },
};

/** Списки { stops: счета по порядку, walkers: кто прошёл, rows: их переводы, вместе с тем, что им возвращали } */
function findRoutes(book, free) {
  const steps = stepsOf(book, free);
  const shared = new Set([...payersOf(steps)].filter(([, who]) => who.size > 1).map(([key]) => key));
  const roads = new Map(); // «счёт счёт счёт» → кто прошёл и какими переводами
  for (const [first, nexts] of steps) for (const second of nexts) for (const third of steps.get(second) ?? []) {
    const stops = [first.to, second.to, third.to];
    if (new Set(stops).size < 3 || !shared.has(keyOf(first, second)) || !shared.has(keyOf(second, third))) continue;
    const key = stops.join('\n');
    if (!roads.has(key)) roads.set(key, []);
    roads.get(key).push([first, second, third]);
  }
  const least = book.scaled(NOSE.path.minAmount);
  return join([...roads.values()].filter(found => new Set(found.map(([row]) => row.from)).size >= NOSE.path.route.people
    && found.some(([, , last]) => last.amount >= least)))
    .map(found => gather(found, book, free));
}

/** Перевод → какие переводы того же человека могли быть следующим шагом: другому человеку и больше. */
function stepsOf(book, free) {
  const { wait, near } = NOSE.path.route, isPerson = id => !book.get(id).shop && !book.get(id).hub, steps = new Map();
  for (const { id, out, hub } of book.accounts.values()) {
    if (hub || out.length < 3) continue;
    const own = out.filter(row => row.to !== id && isPerson(row.to) && free(row));
    own.forEach((row, i) => {
      const next = own.slice(i + 1, i + 1 + near)
        .filter(({ to, time, amount }) => to !== row.to && time - row.time <= wait && amount > row.amount);
      if (next.length) steps.set(row, next);
    });
  }
  return steps;
}

const keyOf = (row, next) => `${row.to}\n${next.to}`;

/** «счёт счёт» → кто сделал такой шаг. */
function payersOf(steps) {
  const payers = new Map();
  for (const [row, nexts] of steps) for (const next of nexts) {
    const key = keyOf(row, next);
    if (!payers.has(key)) payers.set(key, new Set());
    payers.get(key).add(row.from);
  }
  return payers;
}

/** Дорога из пяти счетов найдётся как несколько троек: складываем вместе те, где есть общие переводы. */
function join(found) {
  const groupOf = new Map(), groups = new Set();
  for (const list of found) {
    const near = new Set(list.flat().map(row => groupOf.get(row)).filter(Boolean));
    const group = new Set([...[...near].flatMap(item => [...item]), ...list.flat()]);
    for (const old of near) groups.delete(old);
    groups.add(group);
    for (const row of group) groupOf.set(row, group);
  }
  return [...groups].map(group => [...group].sort((a, b) => a.time - b.time));
}

/** Все переводы между этими людьми и счетами дороги, пока человек по ней шёл. */
function gather(found, book, free) {
  const walkers = [...new Set(found.map(row => row.from))], places = new Set(found.map(row => row.to));
  const rows = walkers.flatMap(id => {
    const own = found.filter(row => row.from === id), { in: income, out } = book.get(id);
    const during = list => between(list, own[0].time - NOSE.path.route.wait, own.at(-1).time).filter(free);
    return [...during(out).filter(row => places.has(row.to)), ...during(income).filter(row => places.has(row.from))];
  });
  const all = [...new Set([...found, ...rows])].sort((a, b) => a.time - b.time);
  const longest = walkers.map(id => found.filter(row => row.from === id)).sort((a, b) =>
    distinct(b, 'to') - distinct(a, 'to'))[0];
  return { walkers, stops: [...new Set(longest.map(row => row.to))], rows: all };
}

const GROUPS = new Set(['pack', 'path']);

/** Кто ещё прошёл по этим же счетам, от трёх и больше, и каждый раз отправлял больше. */
function findLate({ kind, rows, walkers }, book, free) {
  if (!GROUPS.has(kind)) return [];
  const { period, people } = NOSE.path.route, payers = new Set(walkers ?? rows.map(row => row.from)), late = [];
  const places = [...groupBy(rows, row => row.to)]
    .filter(([id, came]) => !payers.has(id) && distinct(came, 'from') >= people)
    .map(([id]) => id);
  if (places.length < 3) return [];
  const near = places.flatMap(id => between(book.get(id).in, rows[0].time - period, rows.at(-1).time + period))
    .filter(row => !payers.has(row.from) && free(row)).sort((a, b) => a.time - b.time);
  for (const [walker, own] of groupBy(near, row => row.from)) {
    const grows = own.every((row, i) => !i || row.amount > own[i - 1].amount);
    if (distinct(own, 'to') < 3 || !grows || book.get(walker).hub) continue;
    const back = between(book.get(walker).in, own[0].time,
      own.at(-1).time)
      .filter(row => places.includes(row.from) && free(row));
    late.push({ walker, rows: [...own, ...back] });
  }
  return late;
}
