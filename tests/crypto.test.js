// Второй файл: переводы на крипто-кошельки. Пёс должен найти настоящий след, не лаять на совпадения и не
// трогать оценки.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { resultsCsv } from '../src/core/results.js';
import { DAY, HOUR, MINUTE } from '../src/core/words.js';
import { findWallets, walletsFrom } from '../src/crypto/match.js';
import { looksLikeCoins, readCoins } from '../src/crypto/read.js';
import { aboutCoins, aboutWallet, trace } from '../src/crypto/words.js';
import { randomFrom } from '../src/fox/town.js';
import { layout } from '../src/graph/layout.js';
import { caseGraph, walletGraph } from '../src/graph/picture.js';
import { buildAccountReport } from '../src/report/account.js';
import { buildReport } from '../src/report/content.js';
import { reasonsCsv } from '../src/report/table.js';
import { checkTowns } from '../tools/check.mjs';

const read = name => readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8');
const plain = text => text.replaceAll('\u00A0', ' ');
const result = analyze(readTransactions(read('transactions.csv')).rows);
const { rows: coins } = readCoins(read('crypto.csv'));
const wallets = findWallets(result, coins), [first, second, honest] = wallets;
const crypto = { file: 'crypto.csv', coins, wallets, example: true };
const coin = (wallet, time, amount) => ({ id: `${wallet} ${time}`, wallet, time, amount });

test('читает три колонки, даже если они названы по-русски и записаны в Excel', () => {
  const { rows, error, problems } = readCoins(
    'Кошелёк;Сумма;Дата и время\nWAL1;393 400,50;24.11.2026 13:31\n;100;24.11.2026 13:31\nWAL2;много;24.11.2026 13:31\nWAL3;100;вчера\n');
  assert.equal(error, null);
  assert.deepEqual(rows.map(({ wallet, amount }) => [wallet, amount]), [['WAL1', 393400.5]]);
  assert.deepEqual(problems.map(({ line }) => line), [3, 4, 5]);
  assert.match(readCoins('wallet,time\nWAL1,2026-11-24 13:31:00\n').error, /amount/);
});

test('отличает файл с кошельками от банковского', () => {
  assert.ok(looksLikeCoins(read('crypto.csv')));
  assert.ok(looksLikeCoins('"wallet_address";"amount";"time"\n'));
  assert.ok(!looksLikeCoins(read('transactions.csv')));
  assert.ok(!looksLikeCoins(''));
  assert.match(readCoins(read('transactions.csv')).error, /^Это банковские переводы/);
});

test('в учебном файле четыре цепочки приводят на один кошелёк, три крупных перевода на другой, а на третий покупает честный человек', () => {
  assert.deepEqual(wallets.map(({ id, links, cases }) => [id, links.length, cases.map(item => item.kind)]), [
    ['WAL0007', 4, ['chain', 'chain', 'chain', 'chain']], ['WAL0011', 3, ['amount', 'amount', 'amount']],
    ['WAL0003', 3, []],
  ]);
  const { coin: came, row, delay } = first.links[2];
  assert.deepEqual([row.id, row.to, row.amount, came.amount, Math.round(delay / MINUTE)], [
    'T000750', 'ACC0093', 405600, 393400, 18,
  ]);
  assert.equal(first.lucky + second.lucky, 0);
});

test('второй файл не меняет ни одной оценки', () => {
  assert.equal(resultsCsv(result.rows), readFileSync(new URL('../results.csv', import.meta.url), 'utf8'));
});

test('на случайные совпадения пёс не лает', () => {
  const { whole, between, spread } = randomFrom(11), start = result.rows[0].time;
  const noise = Array.from(
    { length: 400 },
    (_, i) => coin(`W${i % 80}`, start + whole(0, 28) * DAY + between(0, 24) * HOUR, spread(45_000, 1)));
  const found = findWallets(result, noise.sort((a, b) => a.time - b.time));
  assert.ok(found.length <= 2, `связал ${found.length} случайных кошельков из 80`);
});

test('одна банковская операция объясняет только один перевод на кошелёк', () => {
  const { row } = first.links[2], came = minutes => coin('W1', row.time + minutes * MINUTE, 400_000);
  const [wallet] = findWallets(result, [came(5), came(9), came(30)]);
  assert.deepEqual(wallet.links.map(link => link.row.id), ['T000750']);
});

test('одного перевода хватает, если деньги пришли быстро', () => {
  const ends = result.cases.map(item => item.rows.at(-1));
  const found = ends.filter(row =>
    findWallets(result, [coin('W1', row.time + 15 * MINUTE, Math.round(row.amount * 0.97))])[0]?.links[0].row === row);
  assert.ok(found.length >= ends.length * 0.8, `нашёл ${found.length} из ${ends.length}`);
});

test('покупка в магазине на кошелёк не ведёт', () => {
  const buy = result.rows.filter(row => result.accounts.get(row.to).shop).sort((a, b) => b.amount - a.amount)[0];
  assert.deepEqual(findWallets(result, [coin('W1', buy.time + 10 * MINUTE, buy.amount * 0.98)]), []);
});

test('если сравнивать нечего, говорит об этом прямо', () => {
  const later = coins.map(item => ({ ...item, time: item.time + 60 * DAY }));
  const one = analyze(readTransactions(read('transactions.csv')).rows.slice(0, 20));
  const about = (list, from) => plain(aboutCoins({ coins: list, wallets: findWallets(from, list) }, from.rows).found);
  assert.match(about(later, result),
    /^Сравнить не с чем: здесь переводы за .+, а в банковском файле за 1–30 ноября\.$/);
  assert.match(about(coins.slice(0, 1), one), /только один день/);
  assert.equal(
    about(coins.filter(item => !wallets.some(({ id }) => id === item.wallet)), result),
    'Ни одно дело на эти кошельки не ведёт.');
  assert.equal(about(coins, result),
    'Пёс взял след: 7 дел ведут на 2 кошелька. Ещё на 1 кошелёк деньги приходят после обычных переводов.');
});

test('объясняет словами и не обвиняет', () => {
  const { story, ask, luck } = aboutWallet(first);
  assert.equal(plain(story),
    'Сюда 4 раза приходило почти столько же, сколько незадолго до этого ушло из банка. Всего 2 259 700 ₸. Деньги ведут сюда из 4 дел. '
    + 'В 1 случае подошёл не один банковский перевод, показан самый вероятный.');
  assert.match(ask, /Проверьте эти дела вместе/);
  assert.match(aboutWallet(honest).ask, /^Ничего: .+ просто покупает криптовалюту$/);
  assert.match(plain(luck), /377 раз .+ не совпали ни разу/);
  assert.equal(plain(trace([first.links[2]]).join('WAL0007')),
    'Похоже, на эти деньги купили криптовалюту: через 18 минут на кошелёк WAL0007 пришло почти столько же, 393 400 ₸.');
  assert.match(
    plain(trace([first.links[2]], { stays: true }).join('WAL0007')),
    /^Но криптовалюту за них, похоже, уже отдали: через 18 минут на кошелёк WAL0007 /);
});

test('граф кошелька: все следы сходятся в нём, даты и счета не налезают друг на друга', () => {
  for (const wallet of [first, second, honest]) {
    const picture = walletGraph(result, wallet);
    const { nodes, width, height } = layout(picture, 880);
    const end = nodes.find(node => node.wallet);
    assert.equal(picture.links.filter(link => link.to === wallet.id).length, wallet.links.length);
    // у честного человека один счёт на разные дни, там дата стоит на стрелках
    assert.equal(nodes.filter(node => node.date).length, wallet.cases.length);
    for (const node of nodes) {
      assert.ok(node === end || node.x < end.x);
      assert.ok(node.x - node.r >= 0 && node.x + node.r <= width && node.y - node.r >= 0 && node.y + node.r <= height);
      for (const other of nodes)
        if (other.id > node.id) assert.ok(Math.hypot(node.x - other.x, node.y - other.y) > node.r + other.r + 2);
    }
  }
});

test('в деле пёс добегает до кошелька', () => {
  const item = result.cases.find(({ rows }) => rows.some(row => row.id === 'T000750'));
  const picture = caseGraph(result, item, false, walletsFrom(wallets, item.rows));
  assert.equal(picture.route.at(-1).to, 'WAL0007');
  assert.equal(caseGraph(result, item).route.at(-1).id, 'T000750');
});

test('отчёт: вместе с кошельком печатаются его дела, а в деле сказано, куда ушли деньги', () => {
  const report = buildReport({ result, marked: new Set(['wallet:WAL0007']), file: 'transactions.csv', crypto });
  assert.equal(plain(report.scope), 'Отмечено для проверки: 1 кошелёк, 4 дела. Остальное в отчёт не вошло.');
  assert.match(report.file, /учебного файла crypto\.csv$/);
  assert.ok(report.cases.every(item => item.traces.length === 1 && item.traces[0].includes('WAL0007')));
  assert.match(
    plain(buildAccountReport({ result, id: 'ACC0093', file: 'transactions.csv', crypto }).traces[0]),
    /^Похоже, на 405 600 ₸, которые пришли 24 ноября, купили криптовалюту/);
});

test('в таблице для Excel появляется колонка с кошельком', () => {
  const [head, ...lines] = reasonsCsv(result.rows, wallets).trimEnd().split('\r\n');
  assert.ok(head.endsWith(';кошелёк') && lines.find(line => line.startsWith('T000750')).endsWith(';WAL0007'));
  assert.equal(lines.filter(line => /;WAL\d{4}$/.test(line)).length, 10);
  assert.ok(!reasonsCsv(result.rows).includes('кошелёк'));
});

test('в выдуманных городах пёс верно называет не меньше 95% дел, которые ведут на кошельки', () => {
  const { real, said, right } = checkTowns(25, { firstSeed: 700 }).coins;
  assert.ok(right / real >= 0.95, `верно назвал ${right} из ${real}`);
  assert.ok(right / said >= 0.95, `зря назвал ${said - right} из ${said}`);
});
