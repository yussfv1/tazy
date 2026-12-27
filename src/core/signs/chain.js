// Цепочка посредников: деньги пришли на счёт и скоро ушли дальше, и так несколько раз подряд.
// СВОЙ ПРИЗНАК внутри: «ромб». По дороге деньги разделили на части, а потом снова собрали на одном счёте.
import { HOUR, after, gap, money, took, transfers } from '../words.js';
import { between, distinct, fitting, groupBy, total } from '../ledger.js';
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
  const passed = book.rows.filter(row => next.has(row.id) && next.get(row.id).every(({ to }) => to !== row.from));
  const enough = rows => new Set(rows.map(row => row.to)).size >= NOSE.chain.minSteps
    && rows.at(-1).time - rows[0].time <= NOSE.chain.wait;
  const fans = (rows, key, kind) => [...groupBy(rows, key).values()]
    .filter(enough)
    .map(list => ({ kind, path: follow(list, next) }));
  return [
    ...fans(
      passed.filter(row => next.get(row.id).length === 1),
      row => `${row.from}\n${next.get(row.id)[0].to}`,
      'diamond'),
    ...fans(passed, row => row.from, 'chain'),
  ];
}

const lasted = path => path.at(-1).time - path[0].time;

/** Возвращает false, если переводов слишком мало и дело открывать рано. */
function openTrail(path, next, report) {
  const kind = isGathered(path, next) ? 'diamond' : countSteps(path, next) >= NOSE.chain.minSteps ? 'chain' : null;
  if (kind && !path.some(row => report.isTaken(row))) noteTrail(kind, path, next, report);
  return Boolean(kind);
}

/** Для каждого входящего перевода ищем, каким переводом (или какими частями) деньги ушли дальше. */
function linkTransfers(book, report, alibi) {
  const { wait, share, part } = NOSE.chain, minAmount = book.scaled(NOSE.chain.minAmount);
  const next = new Map();
  const pieces = new Set(); // части суммы, которую уже разделили: за ними идём, даже если они небольшие
  const usable = row => row.amount >= minAmount * part && !alibi.has(row.id) && !report.isTaken(row);

  for (const income of book.rows) {
    const account = book.get(income.to);
    if (account.shop || account.hub || !usable(income) || (income.amount < minAmount && !pieces.has(income.id)))
      continue;
    const left = between(account.out, income.time - 1,
      income.time + wait)
      .filter(row => usable(row) && !book.get(row.to).shop);
    const whole = left.find(row => row.amount <= income.amount && row.amount >= income.amount * share);
    if (whole) { next.set(income.id, [whole]); continue; }

    const parts = fitting(left.filter(row => row.amount >= income.amount * part), income.amount);
    if (parts.length > 1 && total(parts) >= income.amount * share) {
      next.set(income.id, parts);
      parts.forEach(row => pieces.add(row.id));
    }
  }
  return next;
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

/** Деньги разделили, и хотя бы две части потом пришли на один и тот же счёт от разных людей. */
function isGathered(path, next) {
  if (!path.some(row => onward(row, next).length > 1)) return false;
  return [...groupBy(path, row => row.to).values()].some(rows => distinct(rows, 'from') > 1);
}

/** Деньги пришли и ушли, но дальше следа нет. Подозрительно, но это ещё не цепочка. */
function notePair(path, report) {
  if (lasted(path) > NOSE.chain.pairWait || path.some(row => report.isTaken(row) || report.has(row, 'chain'))) return;
  const text = `Деньги пришли на счёт и ${after(gap(path[0].time, path.at(-1).time))} почти целиком ушли дальше`;
  for (const row of path) report.note(row, 'chain', NOSE.chain.pairWeight, text);
}

function noteTrail(kind, path, next, report) {
  const straight = path.every(row => onward(row, next).length < 2);
  report.open(kind, path, {
    next: Object.fromEntries(path.map(row => [row.id, onward(row, next).map(item => item.id)])),
  });
  report.note(path[0], kind, NOSE.chain.weight,
    `Отсюда пошёл след: ${transfers(path.length)} друг за другом за ${took(path[0].time, path.at(-1).time)}`);
  path.slice(1).forEach((row, i) => {
    const text = kind === 'diamond' ? 'Деньги разделили на части, провели через разные счета и снова собрали'
      : straight ? `Шаг ${i + 2} из ${path.length}: деньги пришли и ${after(gap(path[i].time, row.time))} ушли дальше`
        : 'Деньги пришли на счёт, их разделили и частями отправили дальше';
    report.note(row, kind, NOSE.chain.weight, text);
  });
}
