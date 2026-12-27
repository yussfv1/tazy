// Ошибки, которые нашёл второй независимый разбор. На каждую свой тест, чтобы она не вернулась.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { askAbout, checkAnswer } from '../src/core/ask-ai.js';
import { parseAmount, readTransactions } from '../src/core/csv.js';
import { explainAccount } from '../src/core/explain.js';
import { findAccount } from '../src/core/search.js';
import { Duty } from '../src/dog/duty.js';
import { sniff } from '../src/dog/sniff.js';
import { alarmText } from '../src/dog/talk.js';
import { accountGraph } from '../src/graph/picture.js';
import { pay, study, usualLife } from './help.js';

const file = analyze(readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8')).rows);
const scores = rows => rows.map(row => row.risk.score);
const HEADER = 'transaction_id,timestamp,sender_account,receiver_account,amount,channel,city,sender_account_age_days';

test('карточка открывается, даже если счёт на тропе только раздавал деньги', () => {
  const people = ['A', 'B', 'C', 'D'];
  const rows = people.flatMap((who, i) => [
    pay(`2026-11-0${2 + i} 10:00`, 'ВОЖАК', who, 2_000 + i * 100),
    pay(`2026-11-0${3 + i} 11:00`, who, 'ПЕРВЫЙ', 20_000 + i * 700),
    pay(`2026-11-0${4 + i} 12:00`, who, 'ВТОРОЙ', 90_000 + i * 1_300),
  ]);
  const { accounts } = study(rows), guide = accounts.get('ВОЖАК');
  assert.ok(guide.notes.some(({ role }) => role === 'guide'));
  assert.match(explainAccount(guide).questions[0], /^Кому и за что вы отправили 4\sперевода, вместе 8\s600\s₸\?$/);
});

test('кольцо не зависает на сотнях одинаковых переводов', () => {
  const road = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const rows = road.slice(1).flatMap((to, i) =>
    Array.from({ length: 100 }, () => pay('2026-11-10 12:00', road[i], to, 30_000)));
  const start = performance.now();
  study(rows);
  assert.ok(performance.now() - start < 5_000, 'разбор идёт дольше пяти секунд');
});

test('на двух шагах видны все тревоги, которые были видны на одном', () => {
  const hot = (id, steps) => accountGraph(file, id, { steps }).links
    .flatMap(({ rows }) => rows).filter(row => row.risk.score >= 70).map(row => row.id);
  for (const [id, { risk }] of file.accounts) if (risk.score >= 40) {
    const wide = new Set(hot(id, 2));
    assert.deepEqual(hot(id, 1).filter(row => !wide.has(row)), [], id);
  }
});

test('перевод самому себе не меняет остаток и не считается дублем', () => {
  const trail = [
    pay('2026-11-10 12:00', 'A', 'B', 100_000), pay('2026-11-10 12:10', 'B', 'C', 95_000),
    pay('2026-11-10 12:20', 'C', 'D', 92_000), pay('2026-11-10 12:30', 'D', 'D', 92_000),
  ];
  assert.match(study(trail).cases[0].now.text, /^Судя по файлу, 92\s000\s₸ ещё на счёте D/);

  const sums = [11_000, 21_000, 31_000];
  const own = sums.flatMap((sum, i) =>
    [pay(`2026-11-1${i} 10:00`, 'A', 'X', sum), pay(`2026-11-1${i} 10:20`, 'A', 'A', sum)]);
  assert.deepEqual(study(own).kinds, []);
});

test('владельца спрашивают о том, что отправил он, а не ему', () => {
  for (const [id, account] of file.accounts)
    for (const question of explainAccount(account).questions) assert.ok(!question.includes(`на счёт ${id}?`), question);
  // наживка: сначала человеку прислали немного, и только потом заплатил он сам
  const rows = ['A', 'B', 'C', 'D'].flatMap((who, i) => [
    pay(`2026-11-10 1${i}:00`, 'ВКЛАД', who, 6_000 + i * 200),
    pay(`2026-11-10 1${i + 4}:00`, who, 'ВКЛАД', 60_000 + i * 900),
  ]);
  const { accounts, kinds } = study(rows);
  assert.deepEqual(kinds, ['bait']);
  assert.match(explainAccount(accounts.get('A')).questions[0], /отправили 60\s000\s₸ на счёт ВКЛАД\?$/);
});

test('ACC123 и acc123 бывают разными счетами', () => {
  const { accounts, rows } = study([
    pay('2026-11-01 12:00', 'ACC123', 'Z', 100), pay('2026-11-01 12:01', 'A', 'acc123', 100_000),
  ]);
  assert.equal(findAccount(accounts, 'acc123'), 'acc123');
  assert.equal(findAccount(accounts, 'ACC123'), 'ACC123');
  assert.equal(findAccount(accounts, 'Acc123'), null, 'подходят оба, значит, выбирать должен человек');
  assert.deepEqual(sniff('проверь ACC123', { accounts, rows }).accounts, ['ACC123']);
  assert.deepEqual(sniff('проверь Acc123', { accounts, rows }).accounts, ['ACC123', 'acc123']);
});

test('цепочка: лишний перевод по дороге её не прячет', () => {
  const chain = [
    pay('2026-11-10 12:00', 'A', 'B', 100_000), pay('2026-11-10 12:02', 'B', 'C', 95_000),
    pay('2026-11-10 12:03', 'C', 'D', 92_000),
  ];
  for (const extra of [81_000, 97_000]) {
    const { kinds } = study([...chain, pay('2026-11-10 12:01', 'B', 'X', extra)]);
    assert.deepEqual(kinds, ['chain'], `лишний перевод на ${extra}`);
    assert.ok(scores(chain).every(score => score >= 70));
  }
});

test('ромб: две части одному и тому же человеку это не разные дороги', () => {
  const direct = [
    pay('2026-11-10 12:00', 'A', 'B', 100_000), pay('2026-11-10 12:01', 'B', 'C', 50_000),
    pay('2026-11-10 12:02', 'B', 'C', 50_000),
  ];
  assert.ok(!study(direct).kinds.includes('diamond'));
});

test('цифры после закрывающей кавычки: строка с ошибкой, а не другая сумма', () => {
  const row = amount => `${HEADER}\nT1,2026-11-01 12:00:00,A,B,${amount},mobile,Алматы,365`;
  const broken = readTransactions(`${row('"100"200')}\nT2,2026-11-01 12:01:00,A,B,500,mobile,Алматы,365`);
  assert.deepEqual([broken.rows.length, broken.problemCount], [1, 1]);
  assert.equal(readTransactions(row('"100200"')).rows[0].amount, 100_200);
  assert.equal(readTransactions(row('"100200" ')).rows[0].amount, 100_200);
});

test('слишком большую сумму не принимаем, как бы её ни записали', () => {
  for (const text of ['1000000000001', '1.000.000.000.001', '1,000,000,000,001', Array(104).fill('999').join('.')])
    assert.equal(parseAmount(text), null, text.slice(0, 20));
  assert.equal(parseAmount('1.000.000,50'), 1_000_000.5);
});

test('ответ нейросети: «85 тыс.» и чужой номер счёта не проходят', () => {
  const question = askAbout(file.accounts.get('ACC0162'));
  const wrong = text => checkAnswer(text, question).wrong;
  assert.deepEqual(wrong('[С1] получил 85 тыс. ₸ на счёт ACC100 [П1].'), ['85 тыс. ₸', 'ACC100']);
  assert.deepEqual(wrong('[С1] получил 464,9 тыс. ₸ [П1], риск 85 из 100.'), []);
  assert.deepEqual(wrong(question.data), [], 'свои же факты обязаны сойтись');
});

test('общий список счетов: про порядок не говорим, он у каждого свой', () => {
  const bills = [['X', 10_300], ['Y', 11_700], ['Z', 12_900]], turn = by => [...bills.slice(by), ...bills.slice(0, by)];
  const rows = ['A', 'B', 'C'].flatMap((who, i) =>
    turn(i).map(([to, sum], n) => pay(`2026-11-10 1${i}:${10 + n * 7}`, who, to, sum)));
  const { cases: [item] } = study([...rows, ...['A', 'B', 'C'].flatMap(id => usualLife(id))]);
  assert.equal(item.kind, 'copy');
  assert.match(item.story, /тем же получателям ровно те же суммы: 10\s300\s₸, 11\s700\s₸, 12\s900\s₸/);
  assert.doesNotMatch(item.story, /сначала|потом/);
});

test('сбор на подарок: если большая часть денег ушла другому человеку, это не подарок', () => {
  const gift = ['A', 'B', 'C', 'D', 'E'].map((who, i) => pay(`2026-11-10 1${i}:00`, who, 'X', 10_000));
  const { rows } = study([...gift, pay('2026-11-10 16:00', 'X', 'Z', 34_000)]);
  assert.ok(rows.every(({ risk }) => risk.alibi !== 'gift'));
  study([...gift, pay('2026-11-10 16:00', 'X', 'Z', 9_000)]);
  assert.match(gift[0].risk.reasons[0].text, /большая часть этих денег другим людям за сутки не ушла/);
});

test('все платят всем: случайные совпадения не становятся тропой или пирамидой', () => {
  let seed = 7919, alarms = 0;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, who = () => `N${Math.floor(random() * 40)}`;
  const rows = Array.from({ length: 1000 }, () => {
    const from = who(), day = 1 + Math.floor(random() * 28), hour = 10 + Math.floor(random() * 10);
    let to = who();
    while (to === from) to = who();
    return pay(`2026-11-${String(day).padStart(2, '0')} ${hour}:30`, from, to, 1_000 + Math.floor(random() * 99_000));
  });
  for (const { kind, rows: own } of study(rows).cases) if (['path', 'pyramid'].includes(kind)) alarms += own.length;
  assert.ok(alarms < 50, `зря ${alarms} из 1000`);
});

test('пёс на посту: про несколько крупных переводов говорит вместе, а не только про последний', () => {
  const usual = [1, 2, 3, 4, 5].map(day => pay(`2026-11-0${day} 12:00`, 'A', `знакомый ${day}`, 9_000));
  const drain = ['X', 'Y', 'X', 'Z', 'Y'].map((to, i) => pay(`2026-11-20 14:${10 + i * 12}`, 'A',
    to,
    64_000 + i * 3_000));
  const duty = new Duty(), alarms = [...usual, ...drain].flatMap(row => duty.add([row]));
  assert.match(alarmText(alarms.at(-1)).map(part => part.strong ?? part.wide ?? part).join(''),
    /^350\s000\s₸ ушли подряд: 5\sпереводов за 48\sминут, и каждый намного больше обычного\.$/);
});
