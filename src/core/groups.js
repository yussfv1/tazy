// Группы: дела, в которых замешан один и тот же счёт. Возможно, за ними стоят одни и те же люди.
// Связываем только через тех, кто двигал чужие деньги. Пострадавшие дела не связывают: обмануть человека могут дважды.
import { between } from './ledger.js';
import { NOSE } from './nose.js';
import { after, day, few, gap, money, period, plural } from './words.js';

const MAX_NAMES = 3; // на больших файлах у группы бывают сотни общих счетов, все номера в название не влезут

const countCases = count => plural(count, 'дело', 'дела', 'дел');

export function findGroups(cases) {
  const casesOf = new Map(), passed = moneyPassed(cases);
  const link = (id, item) => {
    if (!casesOf.has(id)) casesOf.set(id, new Set());
    casesOf.get(id).add(item);
  };
  for (const item of cases) for (const id of item.suspects) link(id, item);
  for (const { id, from, to } of passed) { link(id, from); link(id, to); }

  const groupOf = new Map(cases.map(item => [item, new Set([item])]));
  for (const linked of casesOf.values()) {
    const all = new Set([...linked].flatMap(item => [...groupOf.get(item)]));
    for (const item of all) groupOf.set(item, all);
  }

  return [...new Set(groupOf.values())].filter(group => group.size > 1)
    .map(group => describe([...group].sort((a, b) => a.start - b.start), casesOf, passed))
    .sort((a, b) => b.cases.length - a.cases.length || b.amount - a.amount)
    .map((group, i) => ({ number: i + 1, ...group }));
}

/** Те же деньги в двух делах: счёт получил сумму в одном, а через несколько дней отправил почти столько же в другом. */
function moneyPassed(cases) {
  const { period: wait, share } = NOSE.link, sent = new Map(), found = [];
  const rows = [...new Set(cases.flatMap(item => item.rows))].sort((a, b) => a.time - b.time);
  for (const row of rows) {
    if (!sent.has(row.from)) sent.set(row.from, []);
    sent.get(row.from).push(row);
  }
  for (const income of rows) {
    const next = between(sent.get(income.to) ?? [], income.time, income.time + wait)
      .find(row =>
        row.amount <= income.amount && row.amount >= income.amount * share && row.cases[0] !== income.cases[0]);
    if (next) found.push({ id: income.to, from: income.cases[0], to: next.cases[0], income, next });
  }
  return found;
}

function describe(cases, casesOf, passed) {
  const shared = [...new Set(cases.flatMap(item => item.accounts))]
    .map(id => ({ id, cases: [...(casesOf.get(id) ?? [])] }))
    .filter(account => account.cases.length > 1)
    .sort((a, b) => b.cases.length - a.cases.length);
  const accounts = new Set(cases.flatMap(item => item.accounts));
  const names = few(shared.map(({ id }) => id), MAX_NAMES);
  const flow = passed.find(({ from }) => cases.includes(from));
  const amount = cases.reduce((sum, item) => sum + item.amount, 0);
  const start = cases[0].start, end = Math.max(...cases.map(item => item.end)), many = shared.length > 1;
  return {
    cases, shared, amount, start, end,
    rows: cases.flatMap(item => item.rows).sort((a, b) => a.time - b.time),
    score: Math.max(...cases.map(item => item.score)),
    title: `${countCases(cases.length)} вокруг ${many ? 'счетов' : 'счёта'} ${names}`,
    when: period(start, end),
    story: `${many ? `Счета ${names} встречаются` : `Счёт ${names} встречается`} сразу в нескольких делах. `
      + `Всего в них ${plural(accounts.size, 'счёт', 'счёта', 'счетов')}${flow ? `. ${aboutFlow(flow)}` : ` и ${money(amount)}.`}`,
    ask: 'Проверьте эти дела вместе: возможно, за ними стоят одни и те же люди',
  };
}

const aboutFlow = ({ id, income, next }) =>
  `Похоже, это одни и те же деньги: ${day(income.time)} ${id} получил ${money(income.amount)}, `
    + `а ${after(gap(income.time, next.time))} отправил дальше ${money(next.amount)}.`;
