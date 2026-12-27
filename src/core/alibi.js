// Алиби: переводы, которые выглядят странно, но у них есть обычное объяснение.
// Без этого шага пёс лаял бы на зарплату, сбор на подарок и крупную покупку.
import { DAY, people, transfers } from './words.js';
import { between, countBy, eachWindow, hour, range, sums } from './ledger.js';
import { CALM, NOSE } from './nose.js';

const SELF = { kind: 'self', text: 'Перевод самому себе: деньги остались у того же человека' };

export function findAlibis(book) {
  const alibi = new Map(book.rows.filter(row => row.from === row.to).map(row => [row.id, SELF]));
  for (const account of book.accounts.values()) {
    salary(account, book, alibi);
    if (!account.shop) gift(account, book, alibi);
  }
  return alibi;
}

/** Зарплата: давний счёт днём платит сразу многим людям, и деньги на это не пришли только что. */
function salary({ in: income, out }, book, alibi) {
  const { workers: enough, period, age, from, to, fresh, extra } = CALM.salary;
  const paid = sums(out), came = sums(income);
  if (out.length < enough) return;
  const isPassed = handedOver(out, book);
  const isDay = row => hour(row.time) >= from && hour(row.time) < to;
  eachWindow(out, period, ['to'], (start, end, workers) => {
    const first = out[start];
    const isNew = first.age !== null && first.age <= age; // возраста в файле может не быть, тогда судим по остальному
    if (workers < enough || isNew || !isDay(first) || !isDay(out[end - 1])) return;
    if (came(...range(income, first.time - DAY, first.time)) > paid(start, end) * fresh) return;
    if (isPassed(start, end)) return;
    const text = `Похоже на зарплату: ${transfers(end - start)} разным людям за пару часов, днём, с давнего счёта`;
    const batch = out.slice(start, end), times = countBy(batch, 'to');
    for (const row of batch) if (times.get(row.to) < extra) alibi.set(row.id, { kind: 'salary', text });
    return end;
  });
}

/**
 * Настоящую зарплату люди тратят каждый по-своему. Если трое и больше сразу передали её одному и тому же человеку,
 * это не зарплата.
 */
function handedOver(rows, book) {
  const { wait, share } = NOSE.chain;
  return sameHands(rows, ({ to, time, amount }) =>
    between(book.get(to).out, time - 1, time + wait).find(row =>
      row.amount <= amount && row.amount >= amount * share && !book.get(row.to).shop)?.to);
}

/**
 * На подарок люди скидываются из своих денег. Если трём и больше эти деньги только что прислал один и тот же
 * человек, это не подарок.
 */
function givenBefore(rows, book) {
  const { wait, share } = NOSE.chain;
  return sameHands(rows, ({ from, time, amount }) =>
    between(book.get(from).in, time - wait, time + 1).find(row =>
      amount <= row.amount && amount >= row.amount * share)?.from);
}

/**
 * Отвечает, есть ли между двумя строками деньги, которые у трёх и больше людей прошли через одни и те же руки.
 * Считает один раз на весь счёт.
 */
function sameHands(rows, personOf) {
  const hands = rows.map(row => ({ person: personOf(row) })), times = countBy(hands, 'person'), until = [0];
  for (const { person } of hands)
    until.push(until.at(-1) + (person !== undefined && times.get(person) >= NOSE.chain.minSteps ? 1 : 0));
  return (start, end) => until[end] > until[start];
}

/** Подарок: много людей прислали одинаковые суммы, и деньги остались у получателя или ушли в магазин. */
function gift(account, book, alibi) {
  const { payers, period, drain, share } = NOSE.collector;
  const income = account.in.filter(row => !alibi.has(row.id)), came = sums(income);
  if (income.length < payers) return;
  // покупка в магазине это и есть подарок
  const passed = account.out.filter(row => !book.get(row.to).shop), spent = sums(passed);
  const isPassed = givenBefore(income, book);
  let told = 0; // до этого места переводы уже объяснили
  eachWindow(income, period, ['from', 'amount'], (start, end, friends, amounts) => {
    // картой платят в магазине, а не другу
    if (friends < payers || amounts > 2 || income[start].channel === 'card') return;
    const last = income[end - 1].time;
    if (spent(...range(passed, last, last + drain)) >= came(start, end) * share) return;
    if (isPassed(start, end)) return;
    const text = `Похоже на общий сбор: ${people(friends)} прислали одинаковые суммы, и другим людям эти деньги не ушли`;
    for (told = Math.max(told, start); told < end; told++) alibi.set(income[told].id, { kind: 'gift', text });
  });
}
