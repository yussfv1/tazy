// Собирает учебный файл с кошельками data/crypto.csv. Запуск: npm run coins
// Этот файл придумали мы: организаторы дали только банковские переводы. Кошельков с такими номерами не бывает.
import { readFileSync, writeFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { DAY, HOUR, MINUTE, stamp } from '../src/core/words.js';
import { randomFrom } from '../src/fox/town.js';

const file = path => new URL(`../${path}`, import.meta.url);
const { rows, cases, groups, accounts } = analyze(
  readTransactions(readFileSync(file('data/transactions.csv'), 'utf8')).rows);
const { whole, between, spread } = randomFrom(9), coins = [];
const put = (wallet, time, amount) => coins.push({ wallet, time, amount: Math.round(amount / 100) * 100 });
/** На кошелёк пришли деньги из этих переводов. how: через сколько минут и какая часть осталась после комиссии */
const follow = (wallet, list, how) => list.forEach((row, i) => put(wallet,
  row.time + how[i][0] * MINUTE + 21_000,
  row.amount * how[i][1]));

// Из четырёх цепочек деньги ушли через банкомат, и потом они пришли на один кошелёк. Ещё три крупных перевода
// привели на другой.
// В банковском файле эти дела ничем не связаны, поэтому увидеть это можно только по второму файлу.
const cash = cases.filter(item =>
  item.kind === 'chain' && item.rows.at(-1).channel === 'atm').map(item => item.rows.at(-1));
const alone = item => !groups.some(group => group.cases.includes(item));
const spikes = cases.filter(item => item.kind === 'amount' && alone(item)).slice(0, 3).map(item => item.rows[0]);
follow('WAL0007', cash.sort((a, b) => a.time - b.time), [[34, 0.974], [27, 0.966], [18, 0.97], [52, 0.971]]);
follow('WAL0011', spikes, [[9, 0.985], [14, 0.981], [23, 0.978]]);

// Честный человек, который время от времени покупает криптовалюту. Пёс увидит связь, но обвинять не станет
const calm = account => account.out.filter(row =>
  row.risk.score < 40 && !row.risk.alibi && row.amount > 20_000 && !accounts.get(row.to).shop);
const [buyer] = [...accounts.values()]
  .filter(account => !account.cases.length)
  .sort((a, b) => calm(b).length - calm(a).length);
follow('WAL0003', calm(buyer).slice(0, 3), [[6, 0.99], [11, 0.985], [8, 0.99]]);

// Остальные кошельки ни при чём
for (let n = 1; n <= 14; n++) {
  const wallet = `WAL${String(n).padStart(4, '0')}`;
  for (let i = whole(2, 6); i > 0; i--)
    put(wallet, rows[0].time + whole(0, 28) * DAY + between(1, 22) * HOUR, spread(45_000, 0.9));
}
coins.sort((a, b) => a.time - b.time);
const lines = coins.map(({ wallet, amount, time }) => `${wallet},${amount},${stamp(time)}\n`);
writeFileSync(file('data/crypto.csv'), `wallet,amount,timestamp\n${lines.join('')}`);
console.log(
  `data/crypto.csv готов: переводов ${coins.length}, кошельков ${new Set(coins.map(coin => coin.wallet)).size}`);
