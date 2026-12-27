// Второй файл к выдуманному городу: переводы на кошельки. Часть продолжает след мошенников, остальное обычные люди.
// Правильные ответы известны, поэтому можно честно посчитать, как часто пёс прав.
import { DAY, HOUR, MINUTE } from '../core/words.js';
import { findWallets } from '../crypto/match.js';
import { randomFrom } from './town.js';

/**
 * @param truth номер операции → вид схемы
 * @returns {{ coins, answers }} answers: перевод на кошелёк → банковская операция, из которой пришли деньги
 */
export function coinsFor(rows, truth, seed) {
  const { whole, between, chance, pick, spread } = randomFrom(seed);
  const coins = [];
  const answers = new Map();
  const first = rows[0].time;
  const days = Math.max(1, Math.floor((rows.at(-1).time - first) / DAY));
  let last = 0;
  const wallet = () => `W${String(++last).padStart(4, '0')}`;
  const put = (id, time, amount, from) => {
    const coin = {
      id: `C${coins.length + 1}`, wallet: id,
      time: Math.round(time / 1000) * 1000, amount: Math.max(500, Math.round(amount / 100) * 100),
    };
    coins.push(coin);
    if (from) answers.set(coin, from);
  };
  const follow = (id, row) => put(id, row.time + between(5, 170) * MINUTE, row.amount * between(0.95, 0.995), row);

  // Мошенники: у шайки от одного до трёх кошельков, туда уходит то, что осталось в конце схемы.
  // Картой платят в магазине, оттуда деньги на кошелёк не уходят
  const hot = rows.filter(row => truth.has(row.id) && row.channel !== 'card');
  const senders = new Set(hot.map(row => row.from));
  const purses = Array.from({ length: whole(1, 3) }, wallet);
  for (const row of hot) if (!senders.has(row.to) && chance(0.6)) follow(pick(purses), row);

  // Одни люди честно покупают крипту со своего счёта, а про других в банковском файле ничего нет
  const calm = rows.filter(row => !truth.has(row.id) && row.amount > 20_000);
  for (let i = whole(3, 10); i > 0 && calm.length; i--) {
    const own = wallet(), buyer = pick(calm).from;
    for (const row of calm.filter(item => item.from === buyer).slice(0, 4)) follow(own, row);
  }
  for (let i = whole(10, 40); i > 0; i--) {
    const own = wallet();
    for (let n = whole(1, 9); n > 0; n--)
      put(own, first + whole(0, days - 1) * DAY + between(0, 24) * HOUR, spread(40_000, 1.1));
  }
  return { coins: coins.sort((a, b) => a.time - b.time), answers };
}

/**
 * Дать городу второй файл и проверить, верно ли пёс сказал, какое дело ведёт на какой кошелёк.
 * @returns real: сколько таких связей на самом деле, said: сколько назвал пёс, right: сколько из них верных,
 *   coins: сколько переводов мошенники отправили на кошельки, exact: у скольких верно назван и сам банковский перевод
 */
export function checkCoins({ seed, town, result }) {
  const { coins, answers } = coinsFor(town.rows, town.truth, seed + 1);
  const wallets = findWallets(result, coins), pair = (item, id) => `${item.number} ${id}`;
  const hot = [...answers].filter(([, row]) => town.truth.has(row.id));
  const rowOf = new Map(wallets.flatMap(({ links }) => links.map(link => [link.coin, link.row])));
  const real = new Set(hot.flatMap(([coin, row]) => row.cases.map(item => pair(item, coin.wallet))));
  const said = new Set(wallets.flatMap(({ id, cases }) => cases.map(item => pair(item, id))));
  return {
    real: real.size, said: said.size, right: [...said].filter(key => real.has(key)).length,
    coins: hot.length, exact: hot.filter(([coin, row]) => rowOf.get(coin) === row).length,
  };
}

/** Сложить проверки многих городов. */
export const addCoins = list => Object.fromEntries(['real', 'said', 'right', 'coins', 'exact'].map(key => [
  key, list.reduce((sum, item) => sum + item[key], 0),
]));
