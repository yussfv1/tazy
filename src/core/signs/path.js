// СВОЙ ПРИЗНАК. Тропа: чужие друг другу люди прошли по одним и тем же счетам. Сначала немного на один,
// потом намного больше на другой. Суммы и дни у всех свои, поэтому поодиночке ничего не видно.
// Так устроены «задания» в мессенджерах, лжеброкеры и «страховые взносы»: людей по одной дороге ведёт один мошенник.
import { duration, money, people } from '../words.js';
import { groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';
import { goneAfter } from './gone.js';

export default {
  finds: [
    {
      id: 'path', name: 'Тропа', own: true, weight: NOSE.path.weight,
      about: 'Трое и больше чужих друг другу людей заплатили на один и тот же счёт, а потом хотя бы вдвое больше на другой, '
        + `тоже общий для всех. Между двумя платежами не больше ${duration(NOSE.path.wait)}. `
        + 'Или двое и больше прошли по трём одинаковым счетам в одном порядке и каждый раз отправляли больше.',
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row);
    // первый взнос у всех одинаковый и похож на сбор на подарок. Но потом те же люди отправили другому намного больше
    const start = row => !report.isTaken(row) && (!alibi.has(row.id) || alibi.get(row.id).kind === 'gift');
    const paths = findPaths(book, start, free).sort((a, b) => b.length - a.length);
    for (const all of paths) {
      const steps = all.filter(({ small, big }) => start(small) && free(big));
      if (steps.length < NOSE.path.people) continue;
      const [{ small: { to: first }, big: { to: last } }] = steps, given = steps.map(({ big }) => big);
      const rows = new Set([...steps.flatMap(({ small, big }) => [small, big]), ...alongside(steps, book, free)]);
      const gone = goneAfter(book.get(last), given, row => free(row) && !rows.has(row));
      report.open('path', [...rows, ...gone], {
        first, last, walkers: steps.map(({ small }) => small.from), small: steps.map(({ small }) => small), big: given,
      });
      const text = `${people(steps.length)} прошли по одним и тем же счетам: сначала немного на ${first}, `
        + `потом на ${last}, вместе ${money(total(given))}`;
      for (const row of [...rows, ...gone]) {
        alibi.delete(row.id);
        report.note(row, 'path', NOSE.path.weight, text);
      }
    }
  },
};

/** Кто прошёл по одной и той же паре счетов: списки из { small, big }, по одному на человека. */
function findPaths(book, start, free) {
  const { wait, near, ratio } = NOSE.path, least = book.scaled(NOSE.path.minAmount), paths = new Map();
  const isPerson = id => !book.get(id).shop && !book.get(id).hub;
  for (const { id, out } of book.accounts.values()) {
    if (!isPerson(id)) continue;
    const own = out.filter(row => start(row) && isPerson(row.to) && row.to !== id);
    own.forEach((small, i) => {
      for (const big of own.slice(i + 1, i + 1 + near)) {
        if (big.time - small.time > wait) break;
        if (big.to === small.to || big.amount < least || big.amount < small.amount * ratio || !free(big)) continue;
        const key = `${small.to}\n${big.to}`;
        if (!paths.has(key)) paths.set(key, new Map());
        if (!paths.get(key).has(id)) paths.get(key).set(id, { small, big });
      }
    });
  }
  return [...paths].filter(([key, walkers]) => walkers.size >= NOSE.path.people && isTrodden(key, walkers, book))
    .map(([, walkers]) => [...walkers.values()].sort((a, b) => a.big.time - b.big.time));
}

/**
 * По тропе должна пройти хотя бы половина тех, кто платил на оба счёта. Если большинство платило им в другом порядке
 * или на другие суммы, это просто два счёта, которые знают многие.
 */
function isTrodden(key, walkers, book) {
  const [first, last] = key.split('\n').map(id => new Set(book.get(id).in.map(({ from }) => from)));
  const both = [...first].filter(id => last.has(id)).length;
  return walkers.size >= both * NOSE.path.most;
}

/**
 * Что ещё на этой тропе: другие счета, с которыми в те же дни имели дело трое из этих людей. Если у счёта
 * намного больше других знакомых, он на тропе случайно.
 */
function alongside(steps, book, free) {
  const { wait, before, people: enough, shared } = NOSE.path;
  const near = steps.flatMap(({ small, big }) => {
    const { in: income, out } = book.get(small.from);
    return [...income, ...out].filter(row =>
      row.time >= small.time - before && row.time <= big.time + wait && row !== small && row !== big && free(row))
      .map(row => ({ row, walker: small.from, other: row.from === small.from ? row.to : row.from }));
  }).filter(({ other }) => !book.get(other).shop && !book.get(other).hub);
  return [...groupBy(near, ({ other }) => other)].filter(([other, list]) => {
    const walkers = new Set(list.map(({ walker }) => walker)).size, { in: income, out } = book.get(other);
    const known = new Set([...income.map(({ from }) => from), ...out.map(({ to }) => to)]).size;
    return walkers >= Math.max(enough, known * shared);
  }).flatMap(([, list]) => list.map(({ row }) => row));
}
