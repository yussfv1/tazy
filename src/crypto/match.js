// Куда деньги ушли из банка: сравниваем переводы на кошельки с банковскими по сумме и времени.
// Оценки переводов и счетов второй файл не меняет: пёс только показывает, где след продолжается.
import { between, lowerBound, total } from '../core/ledger.js';
import { NOSE } from '../core/nose.js';
import { DAY, HOUR, MINUTE, gap } from '../core/words.js';

const { wait, fee, chance: MAX_CHANCE, rare: RARE } = NOSE.coin;
// на сколько сдвигаем переводы, когда ищем случайные совпадения
const MAX_DAYS = 30, SIDE = 3 * HOUR, STEP = 30 * MINUTE;
// если дней в файле мало, сдвигаем мельче, чтобы попыток хватило
const ENOUGH = 200;

/**
 * @param coins переводы на кошельки по времени: { id, wallet, time, amount }
 * @returns кошельки, связанные с банком: от самых уверенных к сомнительным.
 *   links: [{ coin, row, delay }], cases: дела, из которых пришли деньги,
 *   tries и lucky: сколько раз пёс сдвигал переводы на другие дни и сколько раз они совпали не хуже
 */
export function findWallets({ rows, accounts }, coins) {
  const start = Math.floor(rows[0].time / DAY) * DAY;
  const days = daysIn(rows);
  const length = days * DAY;
  const shifts = allShifts(days);
  // конец месяца склеен с началом
  const move = (time, shift) => start + (((time + shift - start) % length) + length) % length;

  // покупка в магазине на кошелёк не уходит
  const bank = rows.filter(row => !accounts.get(row.to).shop).sort((a, b) => a.amount - b.amount);
  const upTo = sum => lowerBound(bank, sum, row => row.amount);
  /** Переводы, из которых могла выйти такая сумма: после комиссии осталось немного меньше. По времени. */
  const sources = ({ amount }) =>
    bank.slice(upTo(amount), upTo(amount / (1 - fee) + 0.01)).sort((a, b) => a.time - b.time);
  const justBefore = (list, time) => between(list, time - wait - 1, time - 1);

  const found = [];
  for (const [id, own] of byWallet(coins)) {
    const pairs = own.map(coin => {
      const from = sources(coin);
      return { coin, from, fit: justBefore(from, coin.time) };
    });
    if (!pairs.some(({ fit }) => fit.length)) continue;

    const tests = pairs.map(({ coin, from, fit }) => {
      const delay = time => time - (justBefore(from, time).at(-1)?.time ?? -Infinity);
      return { coin, fit, ...howRare(delay(coin.time), shifts.map(shift => delay(move(coin.time, shift)))) };
    });
    const now = sum(tests, test => test.weight);
    const lucky = shifts.filter((_, i) => sum(tests, test => test.others[i]) >= now - 1e-9).length;
    if ((1 + lucky) / (1 + shifts.length) > MAX_CHANCE) continue;

    found.push({ id, own, lucky, weight: now, tests: tests.filter(({ rate }) => rate <= RARE) });
  }

  const used = new Set(), sure = found.sort((a, b) => a.lucky - b.lucky || b.weight - a.weight);
  const wallets = sure.map(({ id, own, lucky, tests }) =>
    describe(id, own, connect(tests, used), { lucky, tries: shifts.length }));
  return wallets.filter(({ links }) => links.length).sort((a, b) =>
    b.cases.length - a.cases.length || b.links.length - a.links.length || b.amount - a.amount);
}

/**
 * Насколько редкое это совпадение. Чем реже оно бывает и чем быстрее пришли деньги, тем больше весит.
 * @param delay через сколько пришли деньги, tries: то же самое после каждого сдвига. Infinity, если ничего не подошло
 * @returns rate: доля сдвигов, где совпало не хуже, others: сколько весило бы совпадение после каждого сдвига
 */
function howRare(delay, tries) {
  const hits = tries.filter(Number.isFinite).sort((a, b) => a - b);
  const upTo = time => lowerBound(hits, time + 1, hit => hit); // время целое, поэтому «+ 1» значит «не позже»
  const rate = time => (Number.isFinite(time) ? (1 + upTo(time)) / (1 + tries.length) : 1);
  const weigh = time => -Math.log(rate(time));
  return { rate: rate(delay), weight: weigh(delay), others: tries.map(weigh) };
}

/**
 * Каждому переводу на кошелёк своя банковская операция: на одни и те же деньги дважды не купишь.
 * used: что уже занято. Если на одни деньги похожи два кошелька, они достаются тому, где совпадение надёжнее.
 */
function connect(tests, used) {
  return tests.flatMap(({ coin, fit }) => {
    // лучше всего перевод, на котором след в банке кончился: дальше деньги и ушли. Потом любой из дела. Из
    // равных последний
    const free = fit.filter(row => !used.has(row));
    const row = free.findLast(isEnd) ?? free.findLast(({ cases }) => cases.length) ?? free.at(-1);
    if (row) used.add(row);
    // sure: подошёл только один банковский перевод. Иначе знаем дело, но не сам перевод
    return row ? [{ coin, row, delay: gap(row.time, coin.time), sure: fit.length === 1 }] : [];
  });
}

/** Внутри дела с этого счёта деньги дальше не ушли. */
const isEnd = ({ to, cases: [item] }) => Boolean(item) && !item.rows.some(({ from }) => from === to);

function describe(id, coins, links, luck) {
  const cases = [...new Set(links.flatMap(({ row }) => row.cases.slice(0, 1)))].sort((a, b) => a.start - b.start);
  return { id, coins, links, cases, amount: total(links.map(({ coin }) => coin)), ...luck };
}

/** На какие кошельки привели эти банковские переводы: [{ wallet, links }] */
export const walletsFrom = (wallets, rows) => wallets
  .map(wallet => ({ wallet, links: wallet.links.filter(({ row }) => rows.includes(row)) }))
  .filter(({ links }) => links.length);

/** Сколько дней в банковском файле. Если один, сдвигать переводы некуда и отличить след от совпадения нельзя. */
export const daysIn = rows => Math.floor(rows.at(-1).time / DAY) - Math.floor(rows[0].time / DAY) + 1;

/** Другие дни того же файла, каждый ещё и на часы раньше и позже. */
function allShifts(days) {
  const shifts = [], step = Math.min(STEP, days * SIDE * 2 / ENOUGH);
  for (let day = 1; day < Math.min(days, MAX_DAYS); day++) {
    for (let side = -SIDE; side <= SIDE; side += step) shifts.push(Math.round(day * DAY + side));
  }
  return shifts;
}

function byWallet(coins) {
  const wallets = new Map();
  for (const coin of coins) {
    if (!wallets.has(coin.wallet)) wallets.set(coin.wallet, []);
    wallets.get(coin.wallet).push(coin);
  }
  return wallets;
}

const sum = (list, value) => list.reduce((all, item) => all + value(item), 0);
