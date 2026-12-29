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
    const isNew = first.age !== null && first.age < age; // возраста в файле может не быть, тогда судим по остальному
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
 * Настоящую зарплату люди тратят каждый по-своему. Если трое передали её одному и тому же человеку или хотя бы половина
 * сразу отправила всё дальше, это не зарплата.
 */
function handedOver(rows, book) {
  const { wait, share } = NOSE.chain;
  return sameHands(rows, ({ to, time, amount }) =>
    between(book.get(to).out, time - 1, time + wait).find(row =>
      row.amount <= amount && row.amount >= amount * share && !book.get(row.to).shop)?.to);
}

/**
 * На подарок люди скидываются из своих денег. Если трём из них эти деньги только что прислал один и тот же человек или
 * хотя бы половина их только что от кого-то получила, это не подарок.
 */
function givenBefore(rows, book) {
  const { wait, share } = NOSE.chain;
  return sameHands(rows, ({ from, time, amount }) =>
    between(book.get(from).in, time - wait, time + 1).find(row =>
      amount <= row.amount && amount >= row.amount * share)?.from);
}

/**
 * Отвечает, чужие ли деньги между двумя строками: у трёх человек они прошли через одни и те же руки или прошли насквозь
 * хотя бы у половины. Считает один раз на весь счёт.
 */
function sameHands(rows, personOf) {
  const hands = rows.map(row => ({ person: personOf(row) })), times = countBy(hands, 'person');
  const count = test => sums(hands.map(({ person }) => ({ amount: Number(person !== undefined && test(person)) })));
  const passed = count(() => true), shared = count(person => times.get(person) >= NOSE.chain.minSteps);
  return (start, end) => shared(start, end) > 0 || passed(start, end) * 2 >= end - start;
}

/** Подарок: много людей прислали одинаковые суммы, и деньги остались у получателя или ушли в магазин. */
function gift(account, book, alibi) {
  const { payers, period, drain } = NOSE.collector;
  const income = account.in.filter(row => !alibi.has(row.id)), came = sums(income);
  if (income.length < payers) return;
  // покупка в магазине это и есть подарок
  const passed = account.out.filter(row => !book.get(row.to).shop), spent = sums(passed);
  const isPassed = givenBefore(income, book), other = otherAmount(income);
  let told = 0; // до этого места переводы уже объяснили
  eachWindow(income, period, ['from', 'amount'], (start, end, friends, amounts) => {
    // картой платят в магазине, а не другу
    if (friends < payers || amounts > 2 || income[start].channel === 'card') return;
    // кто-то мог внести за двоих, но миллион рядом с сотней это не общий сбор
    const pair = [income[start], income[other[start]] ?? income[start]].map(row => row.amount);
    if (amounts > 1 && Math.max(...pair) > Math.min(...pair) * CALM.gift.spread) return;
    const gone = spent(...range(passed, income[start].time - 1, income[end - 1].time + drain));
    if (gone > came(start, end) * CALM.gift.spent) return;
    if (isPassed(start, end)) return;
    const text = `Похоже на общий сбор: ${people(friends)} прислали `
      + `${amounts > 1 ? 'похожие' : 'одинаковые'} суммы, и ${gone ? 'большая часть этих денег' : 'эти деньги'} `
        + `другим людям за сутки не ${gone ? 'ушла' : 'ушли'}`;
    for (told = Math.max(told, start); told < end; told++) alibi.set(income[told].id, { kind: 'gift', text });
  });
}

/** Для каждой строки номер следующей, где сумма другая. */
function otherAmount(rows) {
  const next = new Array(rows.length).fill(rows.length);
  for (let i = rows.length - 2; i >= 0; i--) next[i] = rows[i].amount === rows[i + 1].amount ? next[i + 1] : i + 1;
  return next;
}
