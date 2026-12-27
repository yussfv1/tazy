// СВОЙ ПРИЗНАК. Под копирку: разные люди шаг за шагом повторяют одни и те же платежи.
// Поодиночке такие платежи обычные. Но чужие друг другу люди не платят одинаково: за ними стоит кто-то один.
import { lowerFirst, money, people, plural } from '../words.js';
import { distinct, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';
import { findCardTests, findPrepayments, findProbes, findSameBills } from './same-steps.js';

/** Что за дело: findCardTests это проба карт и так далее. По этому слову выбираем текст в cases.js и roles.js. */
const WAYS = { cards: findCardTests, prepay: findPrepayments, bills: findSameBills, probe: findProbes };

const MAX_SUMS = 4;

export default {
  finds: [
    {
      id: 'copy', name: 'Под копирку', own: true, weight: NOSE.copy.weight,
      about: 'Разные люди сделали одни и те же платежи: тем же получателям и на те же суммы. '
        + 'Или каждый сначала отправил мелочь для пробы, а потом крупную сумму на тот же счёт.',
    },
  ],

  find(book, report, alibi) {
    for (const [way, search] of Object.entries(WAYS)) {
      const free = row => !alibi.has(row.id) && !report.isTaken(row);
      for (const rows of joinShared(search(book, free))) {
        report.open('copy', rows, { way });
        const paid = repeated(rows, way), who = people(distinct(paid, 'from'));
        const text = {
          probe: () =>
            `${who} отправили на счёт ${paid[0].to} сначала мелочь, а потом крупную сумму, всего ${money(total(paid))}`,
          bills: () => `${who} отправили тем же получателям ровно те же суммы: ${bills(rows)}`,
        }[way]?.()
          ?? `${who} делали одни и те же платежи: ${steps(rows)}${wentAll(rows) ? '' : ', но кто-то прошёл не все шаги'}`;
        const own = new Set(paid), further = `Деньги пошли дальше с этого счёта, а собрали их так: ${lowerFirst(text)}`;
        const also = `С этого счёта в те же часы ушли деньги и после пробы: ${lowerFirst(text)}`;
        for (const row of rows)
          report.note(row, 'copy', NOSE.copy.weight, own.has(row) ? text : row.from === paid[0].to ? further : also);
      }
    }
  },
};

/** Переводы тех, кто повторял шаги. После пробы в деле есть ещё и то, что ушло со счёта дальше. */
export const repeated = (rows, way) => (way === 'probe' ? rows.filter(row => row.to === rows[0].to) : rows);

/** Все сделали одинаковое число шагов. */
export const wentAll = rows => new Set([...groupBy(rows, row => row.from).values()].map(own => own.length)).size === 1;

/** «сначала 40 ₸, потом 500 ₸»: шаги у всех одинаковые, поэтому берём их у того, кто прошёл больше всех. */
export function steps(rows) {
  const longest = [...groupBy(rows, row => row.from).values()].reduce((a, b) => (b.length > a.length ? b : a));
  const [first, ...rest] = longest.map(row => money(row.amount)), shown = rest.slice(0, 3);
  const more = rest.length > shown.length ? ` и ещё ${plural(rest.length - shown.length, 'раз', 'раза', 'раз')}` : '';
  return `сначала ${first}${shown.map(sum => `, потом ${sum}`).join('')}${more}`;
}

/** «10 000 ₸, 11 000 ₸ и ещё 2 суммы»: порядок у каждого свой, поэтому о нём не говорим. */
export function bills(rows) {
  const sums = [...new Set(rows.map(row => row.amount))].sort((a, b) => a - b), rest = sums.length - MAX_SUMS;
  return `${sums.slice(0, MAX_SUMS).map(money).join(', ')}${rest > 0 ? ` и ещё ${plural(rest, 'сумма', 'суммы', 'сумм')}` : ''}`;
}

/** Четыре шага найдутся как две тройки: складываем вместе находки, у которых есть общие переводы. */
function joinShared(found) {
  const groupOf = new Map(); // перевод → список, в котором он уже лежит
  for (const rows of found) {
    const lists = new Set(rows.map(row => groupOf.get(row)).filter(Boolean));
    const [main = [], ...others] = [...lists].sort((a, b) => b.length - a.length); // короткие списки кладём в длинный
    for (const row of [...rows.filter(row => !groupOf.has(row)), ...others.flat()])
      if (groupOf.get(row) !== main) { groupOf.set(row, main); main.push(row); }
  }
  return [...new Set(groupOf.values())].map(rows => rows.sort((a, b) => a.time - b.time));
}
