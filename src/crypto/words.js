// Что сказать про кошелёк: история, совет и строки для карточек. Везде «похоже», потому что это только совпадение
// суммы и времени.
import { distinct, total } from '../core/ledger.js';
import { DAY, after, day, money, period, plural, times, transfers } from '../core/words.js';
import { daysIn, walletsFrom } from './match.js';

const countWallets = count => plural(count, 'кошелёк', 'кошелька', 'кошельков');

/** Сколько денег дела ещё можно застать на счёте. За что уже отдали криптовалюту, то спасать поздно. */
export function stillThere({ now }, found) {
  const sold = new Set(found.flatMap(({ links }) => links.map(({ row }) => row)));
  return Math.max(0, now.left - total([...sold]));
}

/** Дела, где деньги ещё можно остановить, сверху самые крупные. */
export const stillIn = (cases, crypto) => cases
  .map(item => ({ item, left: stillThere(item, walletsFrom(crypto?.wallets ?? [], item.rows)) }))
  .filter(({ left }) => left > 0).sort((a, b) => b.left - a.left);

export function aboutWallet({ id, links, cases, amount, tries, lucky }) {
  const [{ coin, row, delay }] = links, one = links.length === 1;
  const check = cases.length > 1
    ? 'Проверьте эти дела вместе'
    : one
    ? 'Совпадение только одно, поэтому перепроверьте его'
    : 'Проверьте это дело';
  const same = one
    ? `После банковского перевода на ${money(row.amount)} сюда ${after(delay)} пришло почти столько же: ${money(coin.amount)}.`
    : `Сюда ${times(links.length)} приходило почти столько же, сколько незадолго до этого ушло из банка. Всего ${money(amount)}.`;
  const unsure = links.filter(({ sure }) => !sure).length;
  const which = unsure && (one
    ? ' Подошёл не один банковский перевод, показан самый вероятный.'
    : ` В ${plural(unsure, 'случае', 'случаях', 'случаях')} подошёл не один банковский перевод, показан самый вероятный.`);
  return {
    title: `Кошелёк ${id}`,
    when: period(links[0].coin.time, links.at(-1).coin.time),
    story: `${same}${cases.length > 1 ? ` Деньги ведут сюда из ${plural(cases.length, 'дела', 'дел', 'дел')}.` : ''}${which || ''}`,
    luck: `Чтобы не принять совпадение за след, пёс ${times(tries)} сдвинул эти переводы на другие дни и часы. `
      + `Так же хорошо они ${lucky ? `совпали ${times(lucky)}` : 'не совпали ни разу'}.`,
    ask: cases.length
      ? `${check} и узнайте у биржи, чей это кошелёк`
      : 'Ничего: дел за этими переводами нет. Похоже, человек просто покупает криптовалюту',
  };
}

/**
 * Продолжение следа для карточки и отчёта: текст до номера кошелька и после него.
 * stays: тенге ещё на счёте. Одно другому не мешает: криптовалюту продаёт другой человек, он берёт тенге себе, а
 * монеты отправляет.
 */
export function trace(links, { bought = 'эти деньги', stays = false } = {}) {
  const [{ coin, delay }] = links;
  const start = stays ? 'Но криптовалюту за них, похоже, уже отдали: ' : `Похоже, на ${bought} купили криптовалюту: `;
  if (links.length === 1)
    return [`${start}${after(delay)} на кошелёк `, ` пришло почти столько же, ${money(coin.amount)}.`];
  const sum = money(total(links.map(link => link.coin)));
  return [`${start}на кошелёк `, ` пришло ${transfers(links.length)}, вместе ${sum}.`];
}

/** То же для карточки счёта: там надо сказать, про какие деньги речь. */
export const boughtBy = ([{ row }, ...rest]) =>
  (rest.length ? 'часть полученных денег' : `${money(row.amount)}, которые пришли ${day(row.time)},`);

/** Строка про второй файл: сколько там всего и что нашлось. */
export function aboutCoins({ coins, wallets }, rows) {
  return {
    size: `${transfers(coins.length)} на ${countWallets(distinct(coins, 'wallet'))}`,
    found: whyNothing(coins, rows) ?? whatFound(wallets),
  };
}

function whatFound(wallets) {
  const hot = wallets.filter(({ cases }) => cases.length), calm = wallets.length - hot.length;
  const cases = new Set(hot.flatMap(wallet => wallet.cases)).size;
  const trail = hot.length
    ? `Пёс взял след: ${plural(cases, 'дело ведёт', 'дела ведут', 'дел ведут')} на ${countWallets(hot.length)}.`
    : 'Ни одно дело на эти кошельки не ведёт.';
  return `${trail}${calm ? ` Ещё на ${countWallets(calm)} деньги приходят после обычных переводов.` : ''}`;
}

/** Бывает, что сравнивать нечего. Об этом надо сказать прямо, а не писать «ничего не нашлось». */
function whyNothing(coins, rows) {
  const here = [coins[0].time, coins.at(-1).time], bank = [rows[0].time, rows.at(-1).time];
  if (here[1] < bank[0] || here[0] > bank[1] + DAY) {
    return `Сравнить не с чем: здесь переводы за ${period(...here)}, а в банковском файле за ${period(...bank)}.`;
  }
  return daysIn(rows) < 2 ? 'В банковском файле только один день, поэтому отличить след от совпадения нельзя.' : null;
}
