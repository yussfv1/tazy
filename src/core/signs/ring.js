// СВОЙ ПРИЗНАК. Кольцо: деньги прошли через несколько счетов и вернулись туда, откуда вышли.
// Так накручивают обороты и запутывают след. В списке примеров из условия этого признака нет.
import { duration, plural } from '../words.js';
import { between } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    { id: 'ring', name: 'Кольцо', own: true, weight: NOSE.ring.weight, about: 'Деньги прошли по кругу через 3–6 счетов и почти целиком вернулись к началу.' },
  ],

  find(book, report, alibi) {
    const { minAmount, weight } = NOSE.ring;
    for (const first of book.rows) {
      if (first.amount < minAmount || alibi.has(first.id) || report.isTaken(first)) continue;
      const ring = closeRing(book, [first]);
      if (!ring) continue;
      const time = duration(ring.at(-1).time - first.time);
      report.open('ring', ring);
      for (const row of ring) {
        report.note(row, 'ring', weight, `Деньги прошли круг через ${plural(ring.length, 'счёт', 'счёта', 'счетов')} и за ${time} вернулись к началу`);
      }
    }
  },
};

/** Ищем продолжение пути, пока он не вернётся на первый счёт. */
function closeRing(book, path) {
  const { period, share, maxSteps } = NOSE.ring;
  const first = path[0], last = path.at(-1);
  if (last.to === first.from) return path.length >= 3 ? path : null;
  if (path.length >= maxSteps) return null;

  const visited = new Set(path.slice(1).map(row => row.from));
  for (const next of between(book.get(last.to).out, last.time, first.time + period)) {
    if (next.amount > last.amount || next.amount < last.amount * share || visited.has(next.to)) continue;
    const ring = closeRing(book, [...path, next]);
    if (ring) return ring;
  }
  return null;
}
