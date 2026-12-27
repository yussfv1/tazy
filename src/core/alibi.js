// Алиби: переводы, которые выглядят странно, но у них есть обычное объяснение.
// Без этого шага пёс лаял бы на зарплату, сбор на подарок и крупную покупку.
import { DAY, people, transfers } from './words.js';
import { eachWindow, hour, range, sums } from './ledger.js';
import { CALM, NOSE } from './nose.js';

const SELF = { kind: 'self', text: 'Перевод самому себе: деньги остались у того же человека' };

export function findAlibis(book) {
  const alibi = new Map(book.rows.filter(row => row.from === row.to).map(row => [row.id, SELF]));
  for (const account of book.accounts.values()) {
    salary(account, alibi);
    if (!account.shop) gift(account, alibi);
  }
  return alibi;
}

/** Зарплата: давний счёт днём платит сразу многим людям, и деньги на это не пришли только что. */
function salary({ in: income, out }, alibi) {
  const { workers: enough, period, age, from, to, fresh } = CALM.salary;
  const paid = sums(out), came = sums(income);
  const isDay = row => hour(row.time) >= from && hour(row.time) < to;
  eachWindow(out, period, ['to'], (start, end, workers) => {
    const first = out[start];
    const isNew = first.age !== null && first.age <= age; // возраста в файле может не быть, тогда судим по остальному
    if (workers < enough || isNew || !isDay(first) || !isDay(out[end - 1])) return;
    if (came(...range(income, first.time - DAY, first.time)) > paid(start, end) * fresh) return;
    const text = `Похоже на зарплату: ${transfers(end - start)} разным людям за пару часов, днём, с давнего счёта`;
    for (const row of out.slice(start, end)) alibi.set(row.id, { kind: 'salary', text });
    return end;
  });
}

/** Подарок: много людей прислали одинаковые суммы, и деньги остались у получателя. */
function gift(account, alibi) {
  const { payers, period, drain, share } = NOSE.collector;
  const income = account.in.filter(row => !alibi.has(row.id)), came = sums(income), spent = sums(account.out);
  let told = 0; // до этого места переводы уже объяснили
  eachWindow(income, period, ['from', 'amount'], (start, end, friends, amounts) => {
    if (friends < payers || amounts > 2) return;
    const last = income[end - 1].time;
    if (spent(...range(account.out, last, last + drain)) >= came(start, end) * share) return;
    const text = `Похоже на общий сбор: ${people(friends)} прислали одинаковые суммы, деньги остались на счёте`;
    for (told = Math.max(told, start); told < end; told++) alibi.set(income[told].id, { kind: 'gift', text });
  });
}
