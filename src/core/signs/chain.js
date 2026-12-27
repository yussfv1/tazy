// Цепочка посредников: деньги пришли на счёт и скоро ушли дальше, и так несколько раз подряд.
// СВОЙ ПРИЗНАК внутри: «ромб». По дороге деньги разделили на части, а потом снова собрали на одном счёте.
import { HOUR, after, gap, money, plural, took, transfers } from '../words.js';
import { between, eachWindow, fitting, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'chain', name: 'Цепочка', own: false, weight: NOSE.chain.weight,
      about: `Три и больше перевода подряд, от ${money(NOSE.chain.minAmount)}: деньги приходят на счёт и не позже чем через ${NOSE.chain.wait / HOUR} часов `
        + 'почти целиком уходят дальше. Всего два таких перевода за три часа дают средний риск.',
    },
    {
      id: 'diamond', name: 'Ромб', own: true, weight: NOSE.chain.weight,
      about: 'Сумму разделили на части, провели через разные счета и снова собрали на одном. Сроки те же, что у цепочки.',
    },
  ],

  find(book, report, alibi) {
    const next = linkTransfers(book, report, alibi), continued = new Set([...next.values()].flat().map(row => row.id));
    const starts = book.rows.filter(row => next.has(row.id) && !continued.has(row.id)); // идём только от начала следа
    // К одним и тем же деньгам могут вести два следа. Верим тому, что длиннее и быстрее, а второй раз их не считаем
    const paths = starts.map(row => follow([row], next)).sort((a, b) => b.length - a.length || lasted(a) - lasted(b));
    const pairs = paths.filter(path => !openTrail(path, next, report));
    for (const { kind, path } of findFans(book, next))
      if (!path.some(row => report.isTaken(row))) noteTrail(kind, path, next, report);
    for (const path of pairs) notePair(path, report);
  },
};

/**
 * Один и тот же счёт отправил деньги трём и больше людям, и все они сразу передали их дальше.
 * Если дальше деньги пришли к одному, это ромб, а если разошлись, то цепочка с ветками. Откуда деньги у первого, в
 * файле не видно.
 */
function findFans(book, next) {
  const { wait, minSteps } = NOSE.chain, found = [];
  const passed = book.rows.filter(row => next.has(row.id) && next.get(row.id).every(({ to }) => to !== row.from));
  const collect = (rows, key, kind) => {
    for (const list of groupBy(rows, key).values()) {
      eachWindow(list, wait, ['to'], (start, end, people) => {
        if (people < minSteps) return;
        found.push({ kind, path: follow(list.slice(start, end), next) });
        return end;
      });
    }
  };
  collect(
    passed.filter(row => next.get(row.id).length === 1),
    row => `${row.from}\n${next.get(row.id)[0].to}`,
    'diamond');
  collect(passed, row => row.from, 'chain');
  return found;
}

const lasted = path => path.at(-1).time - path[0].time;

/** Возвращает false, если переводов слишком мало и дело открывать рано. */
function openTrail(path, next, report) {
  const kind = isGathered(path, next) ? 'diamond' : countSteps(path, next) >= NOSE.chain.minSteps ? 'chain' : null;
  if (kind && !path.some(row => report.isTaken(row))) noteTrail(kind, path, next, report);
  return Boolean(kind);
}

/**
 * Для каждого входящего перевода ищем, каким переводом (или какими частями) деньги ушли дальше.
 * Подходят несколько: идём туда, где след длиннее, а из равных туда, куда ушло больше.
 */
function linkTransfers(book, report, alibi) {
  const { wait, share, part } = NOSE.chain, minAmount = book.scaled(NOSE.chain.minAmount);
  const usable = row => row.amount >= minAmount * part && !alibi.has(row.id) && !report.isTaken(row);
  const known = new Map(), NOWHERE = { rows: [], steps: 0 }; // steps: сколько ещё шагов деньги пройдут после перевода
  const lookOnward = income => {
    if (known.has(income)) return known.get(income);
    known.set(income, NOWHERE); // деньги могут вернуться сюда же в ту же минуту
    const { hub, shop, out } = book.get(income.to);
    const left = hub || shop ? [] : between(out, income.time - 1, income.time + wait)
      .filter(row => usable(row) && !book.get(row.to).shop);
    const isWhole = row => row.amount <= income.amount && row.amount >= income.amount * share;
    const longest = rows => 1 + Math.max(...rows.map(row => lookOnward(row).steps));
    const [whole] = left.filter(isWhole).sort((a, b) => longest([b]) - longest([a]) || b.amount - a.amount);
    const large = left.filter(row => row.amount >= income.amount * part), inTurn = fitting(large, income.amount);
    // первым мог уйти посторонний платёж. Тогда собираем сумму из самых крупных частей
    const parts = total(inTurn) >= income.amount * share ? inTurn : largestOf(large, income.amount);
    if (whole) known.set(income, { rows: [whole], steps: longest([whole]) });
    else if (parts.length > 1 && total(parts) >= income.amount * share)
      known.set(income, { rows: parts, steps: longest(parts) });
    return known.get(income);
  };
  // считаем с конца: тогда следующий шаг уже известен, и длинный след не переполнит память
  for (let i = book.rows.length - 1; i >= 0; i--) if (usable(book.rows[i])) lookOnward(book.rows[i]);

  const next = new Map(), pieces = new Set(); // части суммы, которую разделили: за ними идём, даже если они небольшие
  for (const income of book.rows) {
    const { rows = [] } = income.amount >= minAmount || pieces.has(income) ? known.get(income) ?? {} : {};
    if (rows.length) next.set(income.id, rows);
    if (rows.length > 1) for (const row of rows) pieces.add(row);
  }
  return next;
}

/** Самые крупные переводы, которые вместе помещаются в эту сумму. */
function largestOf(rows, sum) {
  let left = sum;
  const taken = new Set([...rows].sort((a, b) => b.amount - a.amount).filter(({ amount }) => {
    if (amount > left) return false;
    left -= amount;
    return true;
  }));
  return rows.filter(row => taken.has(row));
}

const onward = (row, next) => next.get(row.id) ?? [];

function follow(starts, next) {
  const found = new Set(starts);
  for (const row of found) for (const following of onward(row, next)) found.add(following);
  return [...found].sort((a, b) => a.time - b.time);
}

/**
 * Сколько раз подряд деньги переходили дальше: самый длинный путь по следу. Строки идут по времени, поэтому
 * хватает одного прохода.
 */
function countSteps(path, next) {
  const steps = new Map([[path[0].id, 1]]);
  for (const row of path)
    for (const { id } of onward(row, next)) steps.set(id, Math.max(steps.get(id) ?? 0, steps.get(row.id) + 1));
  return Math.max(...steps.values());
}

/** Деньги разделили, и хотя бы две части потом сошлись на одном счёте. Возврат тому, кто делил, не считается. */
function isGathered(path, next) {
  return path.some(row => {
    // две части одному и тому же человеку это ещё не разные дороги
    const roads = [...groupBy(onward(row, next), part => part.to).values()], met = new Set();
    if (roads.length < 2) return false;
    return roads.some(parts => {
      const ends = new Set(follow(parts, next).map(item => item.to).filter(id => id !== row.to));
      if ([...ends].some(id => met.has(id))) return true;
      for (const id of ends) met.add(id);
      return false;
    });
  });
}

/** Деньги пришли и ушли, но дальше следа нет. Подозрительно, но это ещё не цепочка. */
function notePair(path, report) {
  if (lasted(path) > NOSE.chain.pairWait || path.some(row => report.isTaken(row) || report.has(row, 'chain'))) return;
  const text = `Деньги пришли на счёт и ${after(gap(path[0].time, path.at(-1).time))} почти целиком ушли дальше`;
  for (const row of path) report.note(row, 'chain', NOSE.chain.pairWeight, text);
}

function noteTrail(kind, path, next, report) {
  report.open(kind, path, {
    next: Object.fromEntries(path.map(row => [row.id, onward(row, next).map(item => item.id)])),
  });
  const before = new Map(path.flatMap(row => onward(row, next).map(item => [item, row]))); // откуда пришли деньги
  const starts = path.filter(row => !before.has(row)).length, straight = starts === 1 && before.size === path.length - 1
    && path.every(row => onward(row, next).length < 2);
  path.forEach((row, i) => report.note(row, kind, NOSE.chain.weight, words(row, i)));

  function words(row, i) {
    const from = before.get(row), time = from && after(gap(from.time, row.time));
    if (!from && starts > 1)
      return `Счёт разослал деньги ${plural(starts, 'человеку', 'людям', 'людям')}, и каждый сразу передал их дальше`;
    if (!from)
      return `Отсюда пошёл след: ${transfers(path.length)} друг за другом за ${took(row.time, path.at(-1).time)}`;
    if (kind === 'diamond') return 'Деньги разделили на части, провели через разные счета и снова собрали';
    if (straight) return `Шаг ${i + 1} из ${path.length}: деньги пришли и ${time} ушли дальше`;
    if (onward(from, next).length > 1) return `Деньги пришли на счёт, их разделили и ${time} отправили дальше`;
    return `Деньги пришли и ${time} ушли дальше`;
  }
}
