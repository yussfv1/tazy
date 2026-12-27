// СВОЙ ПРИЗНАК. Под копирку: разные люди шаг за шагом повторяют одни и те же платежи.
// Поодиночке такие платежи обычные. Но чужие друг другу люди не платят одинаково: за ними стоит кто-то один.
import { money, people, plural } from '../words.js';
import { distinct, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';
import { findCardTests, findPrepayments, findProbes, findSameBills } from './same-steps.js';

/** Что за дело: findCardTests это проба карт и так далее. По этому слову выбираем текст в cases.js и roles.js. */
const WAYS = { cards: findCardTests, prepay: findPrepayments, bills: findSameBills, probe: findProbes };

export default {
  finds: [
    {
      id: 'copy', name: 'Под копирку', own: true, weight: NOSE.copy.weight,
      about: 'Разные люди повторили одни и те же шаги: тем же получателям, на те же суммы, в том же порядке. '
        + 'Или каждый сначала отправил мелочь для пробы, а потом крупную сумму на тот же счёт.',
    },
  ],

  find(book, report, alibi) {
    for (const [way, search] of Object.entries(WAYS)) {
      const free = row => !alibi.has(row.id) && !report.isTaken(row);
      for (const rows of joinShared(search(book, free))) {
        report.open('copy', rows, { way });
        const paid = repeated(rows, way), who = people(distinct(paid, 'from'));
        const text = way === 'probe'
          ? `${who} отправили сюда сначала мелочь, а потом крупную сумму, всего ${money(total(paid))}`
          : `${who} сделали одни и те же платежи: ${steps(rows)}`;
        for (const row of rows) report.note(row, 'copy', NOSE.copy.weight, text);
      }
    }
  },
};

/** Переводы тех, кто повторял шаги. После пробы в деле есть ещё и то, что ушло со счёта дальше. */
export const repeated = (rows, way) => (way === 'probe' ? rows.filter(row => row.to === rows[0].to) : rows);

/** «сначала 40 ₸, потом 500 ₸»: шаги у всех одинаковые, поэтому берём их у того, кто прошёл больше всех. */
export function steps(rows) {
  const longest = [...groupBy(rows, row => row.from).values()].reduce((a, b) => (b.length > a.length ? b : a));
  const [first, ...rest] = longest.map(row => money(row.amount)), shown = rest.slice(0, 3);
  const more = rest.length > shown.length ? ` и ещё ${plural(rest.length - shown.length, 'раз', 'раза', 'раз')}` : '';
  return `сначала ${first}${shown.map(sum => `, потом ${sum}`).join('')}${more}`;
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
