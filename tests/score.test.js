// Оценка и слова к ней: по весам на экране её можно пересчитать.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { ALIBI_LIMIT, VICTIM_LIMIT } from '../src/core/nose.js';
import { combine, topReasons } from '../src/core/score.js';
import { after, age, duration, few, fullPeriod, gap, took } from '../src/core/words.js';

const { rows, accounts, cases } = analyze(
  readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8')).rows);
const plain = text => text.replaceAll('\u00A0', ' ');

test('по причинам на экране можно пересчитать оценку перевода', () => {
  for (const { id, risk } of rows) {
    if (risk.alibi) assert.ok(risk.score <= ALIBI_LIMIT, id);
    else assert.equal(combine(risk.reasons), risk.score, id);
  }
});

test('у счетов тоже, только пострадавших и получателей не поднимаем выше ' + VICTIM_LIMIT, () => {
  for (const { id, risk, notes } of accounts.values()) {
    if (!notes.length) continue;
    const counted = combine(risk.reasons);
    assert.ok(
      Math.abs(counted - risk.score) <= 1 || (risk.score === VICTIM_LIMIT && counted > VICTIM_LIMIT),
      `${id}: ${counted} и ${risk.score}`);
  }
});

test('лишние причины собраны в одну строку, а общий вес не потерялся', () => {
  const reasons = [80, 15, 12, 10, 10].map((weight, i) => ({ weight, text: `Причина ${i}` }));
  const short = topReasons(reasons);
  assert.equal(short.length, 3);
  assert.equal(short[2].text, 'Мелкие странности: причина 2; причина 3; причина 4');
  assert.equal(combine(short), combine(reasons));
  const large = topReasons([80, 60, 50, 40].map((weight, i) => ({ weight, text: `Причина ${i}` })));
  assert.equal(large[2].text, 'Причина 2. Причина 3', 'большие причины мелочью не называем');
  // округлять можно только в самом конце, иначе лесенка на экране разойдётся с оценкой на единицу
  for (let i = 0; i < 2_000; i++) {
    const many = [65, 41, 10 + i % 29, 5 + i % 13, 3 + i % 7].map(weight => ({ weight, text: 'Причина' }));
    assert.equal(combine(topReasons(many)), combine(many), String(many.map(({ weight }) => weight)));
  }
});

test('оценка дела равна оценке его самого подозрительного перевода', () => {
  for (const item of cases) assert.ok(item.rows.includes(item.top) && item.top.risk.score === item.score);
});

test('где деньги: ушли через банкомат, ещё на счёте или уже ушли дальше', () => {
  const now = id => plain(cases.find(item => item.rows.some(row => row.id === id)).now.text);
  assert.equal(now('T000750'), '405 600 ₸ ушли через банкомат 24 ноября, 13:13. Скорее всего, их сняли наличными.');
  assert.match(now('T000626'), /^Судя по файлу, 413 400 ₸ ещё на счёте ACC0164/);
  assert.match(now('T000365'), /^Со счёта ACC0208 деньги уже могли уйти/);
  assert.match(now('T000755'),
    /^Судя по файлу, 160 950 ₸ ещё на счёте ACC0188. Остальное, 46 750 ₸, уже ушло/,
    'кольцо вернулось на первый счёт');
});

test('слова: время, возраст, период и длинный список', () => {
  const minute = 60_000;
  // На экране времена без секунд. 11:52:47 и 12:41:15 человек видит как 11:52 и 12:41, значит, прошло 49 минут, а не 48
  const early = Date.parse('2026-11-24T11:52:47Z'), late = Date.parse('2026-11-24T12:41:15Z');
  assert.deepEqual([took(early, late), took(early, early + 5000), after(gap(early, early + 5000))].map(plain), [
    '49 минут', '1 минуту', 'меньше чем через минуту',
  ]);
  assert.deepEqual([81, 120, 149, 27 * 60].map(minutes => plain(duration(minutes * minute))), [
    '81 минуту', '2 часа', '2 ч 29 мин', '27 часов',
  ]);
  assert.deepEqual([17, 400, 1905, 21 * 365].map(days => plain(age(days))), [
    '17 дней', 'больше года', 'больше 5 лет', 'больше 21 года',
  ]);
  assert.equal(plain(fullPeriod(Date.UTC(2026, 10, 1), Date.UTC(2026, 10, 30))), '1–30 ноября 2026');
  assert.equal(plain(fullPeriod(Date.UTC(2026, 11, 28), Date.UTC(2027, 0, 3))), '28 декабря 2026 – 3 января 2027');
  assert.equal(few(['A', 'B', 'C', 'D'], 3), 'A, B, C и ещё 1');
});
