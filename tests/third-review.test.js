// Ошибки, которые нашёл третий независимый разбор. На каждую свой тест, чтобы она не вернулась.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { askAbout, checkAnswer } from '../src/core/ask-ai.js';
import { parseAmount, readTransactions } from '../src/core/csv.js';
import { explainAccount } from '../src/core/explain.js';
import { findWallets } from '../src/crypto/match.js';
import { readCoins } from '../src/crypto/read.js';
import { Alarms } from '../src/dog/alarms.js';
import { Duty } from '../src/dog/duty.js';
import { sniff } from '../src/dog/sniff.js';
import { alarmText, isNumber, splitSecrets } from '../src/dog/talk.js';
import { readAnswers } from '../src/fox/answers.js';
import { buildReport } from '../src/report/content.js';
import { sameCase } from '../src/ui/moved.js';
import { pay, study } from './help.js';

const scores = rows => rows.map(row => row.risk.score);
/** Переводы по одному в минуту: [откуда, куда, сколько, что ещё указать]. */
const minutes = list => list.map(([from, to, amount, more], i) =>
  pay(`2026-11-01 12:${String(i).padStart(2, '0')}`, from, to, amount, more));
const card = city => ({ channel: 'card', city });
const said = text => text.map(part => part.strong ?? part.wide ?? part).join('');

test('перевод самому себе в другом городе не роняет разбор', () => {
  const rows = minutes([['A', 'B', 1_000, card('Алматы')], ['A', 'A', 1_000, card('Актобе')]]);
  assert.equal(study(rows).cases.length, 1);
});

test('телепорт и цепочка с общим переводом это две тревоги, и кнопка открывает свою', () => {
  const rows = minutes([
    ['A', 'X', 100_000, card('Алматы')], ['A', 'B', 100_000, card('Актобе')], ['B', 'C', 95_000], ['C', 'D', 92_000],
  ]);
  const queue = new Alarms(), duty = new Duty(rows.slice(0, 1));
  queue.add(duty.add(rows.slice(1)));
  const { cases } = analyze(rows);
  assert.deepEqual(queue.list.map(({ item }) => item.kind).sort(), ['chain', 'teleport']);
  for (const { item } of queue.list) assert.equal(sameCase(cases, item).kind, item.kind);
});

test('в отчёте у перевода та же оценка, что и на экране', () => {
  const result = study([
    ...minutes([['A', 'X', 10_000, card('Алматы')], ['A', 'Y', 30_000, card('Актобе')]]),
    pay('2026-11-10 12:00', 'A', 'V', 1_000, { city: 'Алматы' }),
  ]);
  const wallets = findWallets(result, readCoins('wallet,amount,timestamp\nW,9900,2026-11-01 12:04').rows);
  const report = buildReport({ result, file: 'x.csv', crypto: { wallets }, marked: new Set(['wallet:W']) });
  const [row] = report.wallets[0].rows, same = result.rows.find(({ id }) => id === row.id);
  assert.equal(row.score, same.risk.score);
  assert.ok(row.score < same.cases[0].score, 'иначе проверять нечего');
});

test('перевод через месяц не отменяет найденное дробление', () => {
  const split = [...'AABCD'].map(from => [from, 'X', 49_900]);
  const late = [...minutes(split), pay('2026-12-01 12:00', 'E', 'X', 49_900)];
  study(late);
  assert.ok(scores(late.slice(0, 5)).every(score => score >= 70), String(scores(late)));
  assert.equal(late.at(-1).risk.score, 0);
});

test('номер из нескольких слов прячется целиком', () => {
  const number = 'KZ1 234 567 890';
  const rows = minutes([...[1, 2, 3, 4].map(i => [`U${i}`, `V${i}`, 500]), [number, 'B', 200_000]]);
  const result = analyze(rows), [alarm] = new Duty().add(rows);
  const open = splitSecrets(said(alarmText(alarm)), word => isNumber(word, result))
    .filter(part => !part.secret).map(part => part.text).join('');
  assert.doesNotMatch(open, /\d/);
});

test('маршрут тревоги идёт по тем же переводам, что и дело', () => {
  const rows = minutes([['A', 'B', 100_000], ['B', 'C', 95_000], ['X', 'C', 93_000], ['C', 'D', 92_000]]);
  const [{ item, trail }] = new Duty().add(rows);
  assert.deepEqual(trail.map(row => row.from), ['A', 'B', 'C']);
  assert.ok(trail.every(row => item.rows.includes(row)));
});

test('наживка: рассказ идёт по порядку, а вопросы только о том, что было', () => {
  const { accounts } = study(minutes([
    ...[...'ABC'].map(from => [from, 'X', 10_000]), ...[...'ABC'].map(to => ['Y', to, 12_000]),
    ...[...'ABC'].map(from => [from, 'X', 30_000]),
  ]));
  assert.match(accounts.get('A').notes[0].text,
    /^Внёс 10\s000\s₸, получил обратно 12\s000\s₸ и сразу внёс ещё 30\s000\s₸/);
  assert.equal(explainAccount(accounts.get('Y')).questions[0], 'За что вы отправили деньги 3\u00a0людям?');
  assert.ok(!explainAccount(accounts.get('X')).questions.some(text => text.includes('ушла дальше')));
});

test('пирамида: не обещаем, что человек потеряет деньги, если их уже вернули', () => {
  const start = [...[...'ABC'].map(from => [from, 'H', 10_000]), ['D', 'H', 33_000]];
  const back = [...'ABC'].map(to => ['H', to, 11_000]);
  assert.match(study(minutes([...start, ...back])).cases[0].story, /1\sчеловек пока не получили? ничего/);
  assert.doesNotMatch(study(minutes([...start, ...back, ['H', 'D', 33_000]])).cases[0].story, /не получил|ни с чем/);
});

test('тропа: суммы первого и второго шага не смешиваются', () => {
  const { cases: [{ kind, story }] } = study(minutes([
    ...[...'ABC'].map(from => [from, 'X', 10_000]), ...[...'ABC'].map((from, i) => [from, 'Y', 40_000 + i]),
    ...[...'ABC'].map(from => [from, 'X', 100_000]),
  ]));
  assert.equal(kind, 'path');
  assert.match(story, /сначала на X, всего 30\s000\s₸, потом на Y, всего 120\s003\s₸/);
});

test('стая: «одним и тем же» только если каждому получателю платили все', () => {
  const pack = lists => study(minutes(lists.flatMap((list, i) =>
    [...list].map(to => ['ABCD'[i], to, 10_000 + i])))).cases[0].story;
  assert.match(pack(['WXYZ', 'WXYZ', 'WXYZ', 'WXYZ']), /заплатили одним и тем же 4\sлюдям/);
  assert.match(pack(['WXYZ', 'WXY', 'WXZ', 'WYZ']), /платили общим получателям: их 4, и каждому .* хотя бы 3\sсчёта/);
});

test('две колонки с одним смыслом: файл не читаем и говорим почему', () => {
  for (const [names, values] of [['amount,amount_kzt', '1,500000'], ['amount_kzt,amount', '500000,1']]) {
    const { rows, error } = readCoins(`wallet,${names},timestamp\nW,${values},2026-11-01 12:00`);
    assert.equal(rows.length, 0);
    assert.match(error, /означают одно и то же/);
  }
});

test('свои ответы: одна операция с двумя разными ответами это ошибка', () => {
  assert.match(readAnswers('transaction_id,label\nT1,1\nT1,0').error, /^Строка 3: операция T1/);
  assert.match(readAnswers('transaction_id,label\nT1,0\nT1,1').error, /^Строка 3: операция T1/);
  assert.equal(readAnswers('transaction_id,label\nT1,1\nT1,1').error, null);
});

test('номер со знаком «/» пёс узнаёт целиком', () => {
  const result = study(minutes([
    ['ACC123', 'Q', 500], ['ACC123/789', 'B', 100_000], ['B', 'C', 95_000], ['C', 'D', 92_000],
  ]));
  assert.deepEqual([...sniff('проверь ACC123/789, срочно', result).accounts], ['ACC123/789']);
});

test('цепочка не теряется, когда деньги в конце разделили на части', () => {
  const rows = minutes([
    ['A', 'B', 100_000], ['B', 'X', 97_000], ['B', 'C', 95_000], ['C', 'D', 45_000], ['C', 'E', 50_000],
  ]);
  study(rows);
  assert.ok(scores([rows[0], ...rows.slice(2)]).every(score => score >= 70), String(scores(rows)));
});

test('валюта посреди числа это ошибка, а с краю нет', () => {
  for (const bad of ['100₸200', '100KZT200', '100тг200']) assert.equal(parseAmount(bad), null, bad);
  for (const good of ['₸ 100 200', '100 200 тг.', '100 200 тенге', '100200KZT'])
    assert.equal(parseAmount(good), 100_200, good);
});

test('ответ нейросети: сумма в чужой валюте и короткий выдуманный счёт отмечены', () => {
  const text = readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8');
  const question = askAbout(analyze(readTransactions(text).rows).accounts.get('ACC0162'));
  assert.deepEqual(checkAnswer('[С1] получил 85 KZT на счёт A85 [П1].', question).wrong, ['85 KZT', 'A85']);
});

test('под копирку: порядок шагов должен быть одинаковым', () => {
  const steps = [['X', 1_000], ['Y', 2_000], ['Z', 5_000]], turned = [steps[1], steps[2], steps[0], steps[1]];
  const { cases } = study(minutes([steps, turned, turned].flatMap((list, i) =>
    list.map(([to, sum]) => ['ABC'[i], to, sum]))));
  assert.doesNotMatch(cases[0].story, /сначала|потом/);
});
