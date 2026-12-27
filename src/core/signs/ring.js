// СВОЙ ПРИЗНАК. Кольцо: деньги прошли через несколько счетов и вернулись туда, откуда вышли.
// Так накручивают обороты и запутывают след. В списке примеров из условия этого признака нет.
import { money, plural, share, took } from '../words.js';
import { between } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'ring', name: 'Кольцо', own: true, weight: NOSE.ring.weight,
      about: `Деньги, от ${money(NOSE.ring.minAmount)}, прошли по кругу через 3–6 счетов и за трое суток почти целиком вернулись к началу.`,
    },
  ],

  find(book, report, alibi) {
    const { weight } = NOSE.ring, minAmount = book.scaled(NOSE.ring.minAmount);
    const free = row => !alibi.has(row.id) && !report.isTaken(row);
    for (const first of book.rows) {
      if (first.amount < minAmount || !free(first)) continue;
      const ring = closeRing(book, [first], free);
      if (!ring) continue;
      const time = took(first.time, ring.at(-1).time);
      report.open('ring', ring);
      for (const row of ring) {
        report.note(
          row, 'ring', weight,
          `Деньги прошли круг через ${plural(ring.length, 'счёт', 'счёта', 'счетов')} и за ${time} вернулись к началу: ${share(ring.at(-1).amount, first.amount)}`,
        );
      }
    }
  },
};

/** Ищем продолжение пути, пока он не вернётся на первый счёт. */
function closeRing(book, path, free) {
  const { period, share: least, whole, maxSteps } = NOSE.ring;
  const first = path[0], last = path.at(-1);
  if (last.to === first.from) return path.length >= 3 && last.amount >= first.amount * whole ? path : null;
  if (path.length >= maxSteps || book.get(last.to).hub) return null;

  const visited = new Set(path.slice(1).map(row => row.from));
  for (const next of between(book.get(last.to).out, last.time - 1, first.time + period)) {
    if (next.amount > last.amount || next.amount < last.amount * least || visited.has(next.to) || !free(next)) continue;
    const ring = closeRing(book, [...path, next], free);
    if (ring) return ring;
  }
  return null;
}
