// Группы: дела, в которых замешан один и тот же счёт. Возможно, за ними стоят одни и те же люди.
// Связываем только через тех, кто двигал чужие деньги. Пострадавшие дела не связывают: обмануть человека могут дважды.
import { money, period, plural } from './words.js';

const MAX_NAMES = 3; // на больших файлах у группы бывают сотни общих счетов, все номера в название не влезут

const countCases = count => plural(count, 'дело', 'дела', 'дел');

export function findGroups(cases) {
  const casesOf = new Map();
  for (const item of cases) for (const id of item.suspects) casesOf.set(id, [...(casesOf.get(id) ?? []), item]);

  const groupOf = new Map(cases.map(item => [item, new Set([item])]));
  for (const linked of casesOf.values()) {
    const all = new Set(linked.flatMap(item => [...groupOf.get(item)]));
    for (const item of all) groupOf.set(item, all);
  }

  return [...new Set(groupOf.values())].filter(group => group.size > 1)
    .map(group => describe([...group].sort((a, b) => a.start - b.start), casesOf))
    .sort((a, b) => b.cases.length - a.cases.length || b.amount - a.amount)
    .map((group, i) => ({ number: i + 1, ...group }));
}

function describe(cases, casesOf) {
  const shared = [...new Set(cases.flatMap(item => [...item.suspects]))]
    .map(id => ({ id, cases: casesOf.get(id) }))
    .filter(account => account.cases.length > 1)
    .sort((a, b) => b.cases.length - a.cases.length);
  const accounts = new Set(cases.flatMap(item => item.accounts));
  const names = shared.slice(0, MAX_NAMES).map(({ id }) => id).join(', ') + (shared.length > MAX_NAMES ? ` и ещё ${shared.length - MAX_NAMES}` : '');
  const amount = cases.reduce((sum, item) => sum + item.amount, 0), start = cases[0].start, end = Math.max(...cases.map(item => item.end));
  return {
    cases, shared, amount, start, end,
    rows: cases.flatMap(item => item.rows).sort((a, b) => a.time - b.time),
    score: Math.max(...cases.map(item => item.score)),
    title: `${countCases(cases.length)} вокруг ${shared.length > 1 ? 'счетов' : 'счёта'} ${names}`,
    when: period(start, end),
    story: `${shared.length > 1 ? `Счета ${names} встречаются` : `Счёт ${names} встречается`} сразу в нескольких делах. Всего в них ${plural(accounts.size, 'счёт', 'счёта', 'счетов')} и ${money(amount)}.`,
    ask: `Проверьте эти дела вместе: возможно, за ними стоят одни и те же люди`,
  };
}
