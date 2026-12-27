// Ошибки, которые нашла чужая строгая проверка 27 декабря. Каждый случай здесь, чтобы они не вернулись.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askAbout, checkAnswer } from '../src/core/ask-ai.js';
import { parseAmount, parseTime, readTransactions } from '../src/core/csv.js';
import { buildLedger } from '../src/core/ledger.js';
import { findWallets } from '../src/crypto/match.js';
import { readAnswers } from '../src/fox/answers.js';
import { arrow, caseGraph } from '../src/graph/picture.js';
import { buildAccountReport } from '../src/report/account.js';
import { pay, study } from './help.js';

const clean = text => text.replaceAll('\u00A0', ' ');
const at = minutes => {
  const time = new Date(Date.UTC(2026, 10, 10, 12, minutes));
  return time.toISOString().slice(0, 16).replace('T', ' ');
};
const list = (count, make) => Array.from({ length: count }, (_, i) => make(i));
const DAY = 24 * 60, THREE = ['A', 'B', 'C'];

test('сбор на подарок: миллион рядом с сотнями и деньги, которые сразу ушли, это не подарок', () => {
  const odd = study(list(5, i => pay(at(i), `X${i}`, 'H', i ? 100 : 1_000_000)));
  assert.ok(odd.rows.every(row => row.risk.alibi !== 'gift'));
  const left = study([
    ...list(5, i => pay(at(i * 10), `X${i}`, 'H', 10_000)), pay(at(35), 'H', 'Z', 40_000),
  ]);
  assert.ok(left.rows.every(row => row.risk.alibi !== 'gift'));
});

test('зарплата: восемь человек сразу передали деньги дальше, пусть и разным людям', () => {
  const { cases } = study([
    ...list(8, i => pay(at(i), 'H', `P${i}`, 30_000)), ...list(8, i => pay(at(10 + i), `P${i}`, `Q${i}`, 30_000)),
  ]);
  assert.equal(cases[0].kind, 'chain');
  assert.equal(cases[0].rows.length, 16);
});

test('стая: у всех трёх счетов должны быть общие получатели, и платить они должны в одно время', () => {
  const pairs = ['A', 'B', 'B', 'C'].flatMap((from, i) =>
    THREE.map((to, j) => pay(at(j * 20 + i), from, `${i < 2 ? 'L' : 'R'}${to}`, 6000)));
  assert.deepEqual(study(pairs).kinds, []);
  const slow = THREE.flatMap((from, i) => THREE.map((to, j) => pay(at(j * 10 * DAY + i), from, `R${to}`, 6000)));
  assert.deepEqual(study(slow).kinds, [], 'растянулось на двадцать дней');
  const quick = THREE.flatMap((from, i) => THREE.map((to, j) => pay(at(j * 60 + i), from, `R${to}`, 6000)));
  assert.deepEqual(study(quick).kinds, ['pack']);
});

test('пирамида: одни новые деньги не могут оплатить три выплаты', () => {
  const rows = [
    ...THREE.map((from, i) => pay(at(i), from, 'H', 10_000)), pay(at(60), 'D', 'H', 10_000),
    ...THREE.map((to, i) => pay(at(61 + i), 'H', to, 12_000)),
  ];
  assert.deepEqual(study(rows).kinds, []);
});

test('быстрый сборщик не мог отправить деньги, которых у него ещё не было', () => {
  const rows = [
    pay(at(0), 'A', 'H', 1000), pay(at(1), 'H', 'X', 199_000), pay(at(2), 'B', 'H', 199_000),
    pay(at(3), 'H', 'Y', 1000),
  ];
  assert.deepEqual(study(rows).kinds, []);
});

test('остаток на счёте: то, что потратили раньше, из этих денег не вычитаем', () => {
  const { cases } = study([
    pay(at(0), 'A', 'B', 49_900), pay(at(2), 'B', 'X', 150_000), pay(at(5), 'A', 'B', 49_900),
    pay(at(10), 'A', 'B', 49_900),
  ]);
  assert.equal(cases[0].kind, 'split');
  assert.equal(cases[0].now.left, 99_800);
});

test('ромб: вернуть часть тому, кто делил, ещё не значит собрать деньги вместе', () => {
  const back = [
    pay(at(0), 'A', 'B', 100_000), pay(at(1), 'B', 'C', 50_000), pay(at(2), 'B', 'D', 50_000),
    pay(at(3), 'C', 'B', 48_000),
  ];
  assert.deepEqual(study(back).kinds, ['chain']);
});

test('ветки: ещё одна такая же пара через два дня не прячет схему', () => {
  const fan = moments => moments.flatMap((time, i) => [
    pay(at(time), 'H', `X${i}`, 30_000), pay(at(time + 30), `X${i}`, `Y${i}`, 30_000),
  ]);
  const { cases, rows } = study(fan([0, 10, 20, 2 * DAY]));
  assert.equal(cases[0].rows.length, 6);
  const next = rows.filter(row => row.from.startsWith('X')).slice(0, 3);
  assert.ok(next.every(row => clean(row.risk.reasons[0].text) === 'Деньги пришли и через 30 минут ушли дальше'));
});

test('наживка: схему видно, даже если ещё один человек ответил на два дня раньше', () => {
  const bites = [0, 2 * DAY, 4 * DAY, 4 * DAY + 20].flatMap((time, i) => [
    pay(at(time), 'H', `X${i}`, 1000), pay(at(time + 1), `X${i}`, 'H', 5000),
  ]);
  assert.deepEqual(study(bites).kinds, ['bait']);
  const { cases } = study([...bites.slice(2), pay(at(4 * DAY + 30), 'H', 'X1', 15_000)]);
  assert.match(clean(cases[0].story), /раздал 3 000 ₸, а 3 человека вернули ему 15 000 ₸/);
});

test('кольцо: если по дороге пропала почти половина, это не круг, а цепочка', () => {
  const ring = part => list(6, i => pay(at(i), 'ABCDEF'[i], 'BCDEFA'[i], Math.round(100_000 * part ** i)));
  assert.deepEqual(study(ring(0.9)).kinds, ['chain']);
  const { cases: [item] } = study(ring(0.98));
  assert.equal(item.kind, 'ring');
  assert.match(clean(item.story), /100 000 ₸ прошли по кругу, .* вернулось 90 392 ₸/);
});

test('ночная серия не тянется до самого дня', () => {
  const { cases } = study(list(12, i => pay(at(-400 + i * 20), 'H', `X${i}`, 20_000)));
  assert.ok(cases[0].rows.length < 12);
  assert.match(cases[0].rows[0].risk.reasons[0].text, /^Ночью и под утро/);
});

test('один тенге рядом с крупным переводом остаётся одним тенге', () => {
  const { rows } = study([
    pay(at(-2 * DAY), 'A', 'P', 1000), pay(at(-DAY), 'A', 'Q', 1000), pay(at(0), 'A', 'H', 1),
    pay(at(120), 'A', 'H', 150_000), pay(at(240), 'A', 'H', 40_000),
  ]);
  assert.deepEqual(rows.slice(2).map(row => row.risk.score >= 70), [false, true, true]);
});

test('чтение: непонятное не принимаем молча', () => {
  for (const sum of ['9'.repeat(310), '0.001', '1e5', 'Infinity']) assert.equal(parseAmount(sum), null, sum);
  assert.equal(parseTime('2026-11-01T12:00:00+99:99'), null);
  assert.equal(parseTime('2026-11-01T12:00:00.900') - parseTime('2026-11-01T12:00:00.100'), 800);
  const head = 'transaction_id,timestamp,sender_account,receiver_account,amount,channel,city,sender_account_age_days';
  const read = (row, more = '') => readTransactions(`${head}${more}\n${row}`);
  assert.match(
    read('T1,2026-11-01 12:00,A,B,1,mobile,Актобе,365,1000000', ',amount').error,
    /amount встречается дважды/);
  assert.match(read('=1+1,2026-11-01 12:00,A,B,1,mobile,Актобе,365').problems[0].text, /похож на формулу/);
  assert.equal(read('T1,2026-11-01 12:00,A,B,1,mobile,Актобе,2e3').rows[0].age, null);
  assert.equal(read('T1,2026-11-01 12:00,A,B,1,mobile,Актобе,365.0').rows[0].age, 365);
});

test('вопрос нейросети: в нём нет номера счёта, даже если он из одних цифр', () => {
  const { accounts } = study([
    pay(at(0), '1234', 'Q', 1000), pay(at(1), '12-34-56-78', 'Z', 1000),
    ...list(5, i => pay(at(10 + i), `X${i}`, '4321', 60_000)), pay(at(40), '4321', '5678', 290_000),
  ]);
  for (const id of ['1234', '12-34-56-78', '4321', '5678']) {
    const { text } = askAbout(accounts.get(id));
    assert.doesNotMatch(text, /1234|12-34|4321|5678/, id);
  }
  assert.match(askAbout(accounts.get('5678')).data, /которые собрал \[С2\]/);
  const { wrong } = checkAnswer('[С1] украл 120 тенге. Срочно заморозьте счёт.', askAbout(accounts.get('1234')));
  assert.deepEqual(wrong, ['украл', '120 тенге', 'заморозьте']);
});

test('кошельки: один банковский перевод не может купить монеты дважды', () => {
  const result = study([pay(at(0), 'A', 'B', 100_000), pay(at(20 * DAY), 'Q', 'R', 1)]);
  const coin = (wallet, minute) => ({ id: wallet, wallet, amount: 99_000, time: parseTime(at(minute)) });
  const found = findWallets(result, [coin('W1', 1), coin('W2', 2)]);
  assert.equal(found.length, 1);
});

test('граф: счета «A B» и «A» не склеиваются в одну стрелку', () => {
  const result = study([pay(at(0), 'A B', 'C', 30_000), pay(at(1), 'C', 'A', 30_000), pay(at(2), 'A', 'B C', 30_000)]);
  assert.deepEqual(caseGraph(result, result.cases[0]).links.map(({ from, to }) => [from, to]),
    [['A B', 'C'], ['C', 'A'], ['A', 'B C']]);
  const { links, route } = caseGraph(result, result.cases[0]), known = new Set(links.map(link => link.key));
  assert.equal(route.length, 3);
  assert.ok(route.every(row => known.has(arrow(row.from, row.to))), 'пёс найдёт каждую стрелку, по которой бежать');
});

test('перевод самому себе это одна операция, а не две', () => {
  const report = buildAccountReport({ result: study([pay(at(0), 'A', 'A', 1000)]), id: 'A', file: 'a.csv' });
  assert.equal(report.transfers.length, 1);
  assert.deepEqual(report.facts.slice(2).map(fact => fact.value), ['1', '0']);
});

test('файл с ответами: опечатка не становится схемой, а пустая пометка ответом', () => {
  const read = (lines, name = 'label') => readAnswers(`transaction_id,${name}\n${lines.join('\n')}`);
  assert.match(read(['X,0', 'Y,1', 'Z,2']).error, /Строка 4: непонятный ответ «2»/);
  assert.match(read(['X,0', 'Y,1', 'Z,опечатка']).error, /непонятный ответ «опечатка»/);
  assert.deepEqual([...read(['X,0', 'Y,1', 'Z,']).known], ['X', 'Y']);
  assert.deepEqual([...read(['X,', 'Y,кольцо'], 'scheme').truth], [['Y', 'кольцо']]);
});

test('много переводов в одну минуту: стая считается быстро', () => {
  const rows = list(3000, i => pay(at(Math.floor(i / 1000) * 60), `F${i % 1000}`, `T${Math.floor(i / 1000)}`, 1000));
  const start = performance.now();
  study(rows);
  assert.ok(performance.now() - start < 5000);
  assert.equal(buildLedger(rows).accounts.size, 1003);
});
