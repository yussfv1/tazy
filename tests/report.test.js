// Отчёт: что в него попадает и открывается ли таблица в Excel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readTransactions } from '../src/core/csv.js';
import { splitLine } from '../src/core/table.js';
import { analyze } from '../src/core/analyze.js';
import { buildAccountReport } from '../src/report/account.js';
import { buildReport, ENDING, MAX_ROWS } from '../src/report/content.js';
import { reasonsCsv } from '../src/report/table.js';
import { pay, study } from './help.js';

const { rows } = readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8'));
const result = analyze(rows);
// номера дел меняются вместе с порядком, а операции нет
const caseOf = id => result.rows.find(row => row.id === id).cases[0].number;
const CHAIN = caseOf('T000743'), RING = caseOf('T000755'), NIGHT = caseOf('T000691'), TRIP = caseOf('T000181');
const now = new Date(2026, 11, 27, 9, 5);
const report = (marked = [], from = result) => buildReport({
  result: from, marked: new Set(marked), file: 'transactions.csv', now,
});
const account = (id, from = result) => buildAccountReport({ result: from, id, file: 'transactions.csv', now });
const plain = text => text.replace(/\u00A0/g, ' ');
// без рисунка, только то, что читают
const words = value => JSON.stringify(value, (key, inner) => (key === 'graph' ? undefined : inner));

test('ничего не отмечено: в отчёте десять самых опасных дел', () => {
  const { cases, scope } = report();
  assert.deepEqual(cases.map(item => item.number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(plain(scope), 'Для проверки ничего не отмечено, поэтому здесь 10 самых опасных дел из 27.');
});

test('отмечены дела: в отчёте только они, от опасных к спокойным', () => {
  const { cases, scope } = report([`case:${TRIP}`, `case:${CHAIN}`]);
  assert.deepEqual(cases.map(item => item.number), [CHAIN, TRIP]);
  assert.equal(plain(scope), 'Отмечено для проверки: 2 дела. Остальное в отчёт не вошло.');
});

test('отмечены перевод и счёт, а дела нет: десятку самых опасных не подсовываем', () => {
  const { cases, transfers, accounts, scope } = report(['row:T000743', 'account:ACC0158', 'account:ACC0162']);
  assert.equal(cases.length, 0);
  assert.deepEqual(transfers.map(row => row.id), ['T000743']);
  assert.deepEqual(accounts.map(account => account.id), ['ACC0162', 'ACC0158']);
  assert.equal(plain(scope), 'Отмечено для проверки: 1 перевод, 2 счёта. Остальное в отчёт не вошло.');
});

test('отмечена группа: в отчёте написано, чем связаны дела, и сами дела целиком', () => {
  const { groups: [group], cases, scope } = report(['group:2']);
  assert.equal(plain(scope), 'Отмечено для проверки: 1 группа, 2 дела. Остальное в отчёт не вошло.');
  assert.deepEqual(cases.map(item => item.number), [RING, NIGHT]);
  assert.equal(plain(group.title), '2 дела вокруг счёта ACC0188');
  assert.match(plain(group.story), /^Счёт ACC0188 встречается сразу в нескольких делах/);
  assert.equal(group.ask, 'Проверьте эти дела вместе: возможно, за ними стоят одни и те же люди.');
  assert.deepEqual(group.cases.map(({ title, link }) => [plain(title), link]), [
    ['Ночная серия: 5 переводов', 'ACC0188: ночная серия'], ['Кольцо: 4 счёта', 'ACC0188: участник кольца'],
  ]);
});

test('дело отмечено и само, и вместе с группой: второй раз не печатаем', () => {
  assert.deepEqual(report(['group:2', `case:${RING}`, `case:${CHAIN}`]).cases.map(item => item.number), [
    RING, CHAIN, NIGHT,
  ]);
});

test('у счёта есть первый вопрос владельцу, а возможного пострадавшего советуем просто спросить', () => {
  const { accounts } = report(['account:ACC0158', 'account:ACC0162']);
  assert.match(accounts.find(account => account.id === 'ACC0158').advice, /мог сам пострадать/);
  assert.equal(
    plain(accounts.find(account => account.id === 'ACC0162').advice),
    'Позвоните владельцу и спросите: «Вам пришло 464 900 ₸ 24 ноября, 12:14. От кого и за что?»');
});

test('в начале отчёта: файл, период, дата и те же числа, что на экране', () => {
  const { file, made, facts, pdfName } = report();
  assert.equal(plain(pdfName), 'Отчёт Тазы, transactions, 27 декабря 2026');
  assert.equal(plain(file), 'Файл transactions.csv, переводы за 1–30 ноября 2026 года');
  assert.equal(plain(made), 'Отчёт собран 27 декабря 2026 года в 09:05');
  assert.deepEqual(facts.map(({ value, name }) => plain(`${value} ${name}`)), [
    '1000 переводов', '205 счетов', '52 570 190 ₸ всего в файле', '27 дел', '102 подозрительных перевода',
  ]);
});

test('сумма отмеченных дел: деньги, которые прошли пять счетов, считаем один раз', () => {
  const { value, name } = report([`case:${CHAIN}`, `case:${RING}`]).facts.at(-1);
  assert.equal(plain(`${value} ${name}`), '690 000 ₸ в отмеченных делах'); // 476 000 и 214 000
});

test('переводы через Новый год: у обеих дат стоит год', () => {
  const { file } = report([],
    study([pay('2026-12-30 10:00', 'A', 'B', 5000), pay('2027-01-02 10:00', 'A', 'B', 5000)]));
  assert.equal(plain(file), 'Файл transactions.csv, переводы за 30 декабря 2026 – 2 января 2027 года');
});

test('в деле есть история, причины, переводы и совет', () => {
  const [item] = report([`case:${CHAIN}`]).cases;
  assert.equal(plain(item.title), 'Цепочка: 5 переводов');
  assert.match(plain(item.story), /^476 000 ₸ за 81 минуту прошли через 4 счёта/);
  assert.equal(plain(item.now), '405 600 ₸ ушли через банкомат 24 ноября, 13:13. Скорее всего, их сняли наличными.');
  assert.equal(plain(item.ask), 'Спросите владельца ACC0158, сам ли он отправил 476 000 ₸.');
  assert.deepEqual(item.rows.map(row => row.id), ['T000743', 'T000744', 'T000748', 'T000749', 'T000750']);
  assert.deepEqual(plain(JSON.stringify(item.rows[4])),
    plain(JSON.stringify({
      id: 'T000750',
      when: '24 ноября, 13:13',
      from: 'ACC0012',
      to: 'ACC0093',
      amount: '405 600 ₸',
      place: 'Астана, банкомат',
      score: 88,
      reasons: ['Шаг 5 из 5: деньги пришли и через 19 минут ушли дальше'],
    })));
});

test('причины объясняют именно ту оценку, которая стоит у дела', () => {
  const { cases } = report(result.cases.map(({ number }) => `case:${number}`));
  assert.equal(cases.length, 27);
  for (const item of cases) {
    const row = result.rows.find(({ id }) => id === item.why.id);
    assert.equal(row.risk.score, item.score);
    assert.deepEqual(item.why.reasons, row.risk.reasons.map(reason => reason.text));
    assert.ok(item.why.reasons.length >= 1 && item.why.reasons.length <= 3);
  }
});

test('одинаковую причину не повторяем в каждой строке таблицы', () => {
  const [collector] = report([`case:${result.cases.find(item => item.kind === 'collector').number}`]).cases;
  assert.ok(collector.rows.every(row => row.reasons.length === 0));
  assert.match(collector.why.reasons[0], /прислали/);
});

test('очень длинное дело показано не целиком, и об этом сказано', () => {
  const many = Array.from(
    { length: MAX_ROWS + 20 },
    (_, i) =>
      pay(
        `2026-11-10 ${String(10 + Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`,
        'A',
        'B',
        49_900));
  const [item] = report([], study(many)).cases;
  assert.equal(item.rows.length, MAX_ROWS);
  assert.equal(plain(item.more), 'Показаны первые 100 переводов из 120. Остальные есть в таблице tazy-prichiny.csv.');
});

test('подозрительного нет: отчёт честно говорит об этом', () => {
  const { cases, scope } = report([], study([pay('2026-11-10 12:00', 'A', 'B', 5000)]));
  assert.equal(cases.length, 0);
  assert.equal(scope, 'Подозрительных дел в файле не нашлось.');
});

test('дел меньше десяти: показаны все', () => {
  const night = ['02:01', '02:04', '02:08', '02:11'].map((time, i) => pay(`2026-11-10 ${time}`, 'A', `B${i}`, 60_000));
  assert.equal(plain(report([], study(night)).scope),
    'Для проверки ничего не отмечено, поэтому здесь 1 дело, больше пёс не нашёл.');
});

test('отчёт никого не обвиняет', () => {
  const marks = [
    ...result.cases.map(({ number }) => `case:${number}`), ...result.groups.map(({ number }) => `group:${number}`),
    ...[...result.accounts.keys()].map(id => `account:${id}`)
  ];
  for (const all of [report(marks), ...[...result.accounts.keys()].map(id => account(id))])
    assert.doesNotMatch(words(all), /виновен|виноват|преступник|заблокир/i);
  assert.equal(ENDING, 'Оценка показывает, куда посмотреть. Она не доказывает вину. Решение принимает человек.');
});

test('у каждого дела есть рисунок пути денег, кроме дел из одного перевода', () => {
  const { cases } = report(result.cases.map(({ number }) => `case:${number}`));
  for (const { graph, rows: shown } of cases) assert.equal(Boolean(graph), shown.length > 1);
  assert.deepEqual(cases.find(item => item.number === CHAIN).graph.nodes.map(node => node.id), [
    'ACC0158', 'ACC0148', 'ACC0162', 'ACC0218', 'ACC0012', 'ACC0093',
  ]);
});

test('отчёт по счёту: кто это, что нашёл пёс, что спросить и все переводы по порядку', () => {
  const sheet = account('ACC0188');
  assert.equal(plain(sheet.pdfName), 'Отчёт Тазы, счёт ACC0188, 27 декабря 2026');
  assert.equal(plain(sheet.role), 'участник кольца, счёту больше 5 лет');
  assert.equal(sheet.score, result.accounts.get('ACC0188').risk.score);
  assert.deepEqual(sheet.facts.slice(2).map(({ value, name }) => `${value} ${name}`), [
    '21 перевод', '17 связанных счетов',
  ]);
  assert.match(plain(sheet.reasons[0].text), /^24 ноября, 15:36\. Деньги прошли по кругу через этот счёт/);
  assert.equal(sheet.reasons[0].ids, 'T000755');
  assert.deepEqual(sheet.cases.map(item => plain(item.title)), [
    'Кольцо: 4 счёта', 'Ночная серия: 5 переводов', 'Ночная серия: 5 переводов',
  ]);
  assert.equal(sheet.transfers.length, 21);
  assert.deepEqual(sheet.transfers[0].id < sheet.transfers.at(-1).id, true);
  assert.equal(sheet.questions.length, 4);
  assert.ok(sheet.graph.nodes.some(node => node.id === 'ACC0188'));
});

test('отчёт по обычному счёту: ничего не выдумываем и вопросов не задаём', () => {
  const sheet = account('ACC0008');
  assert.deepEqual([sheet.score, sheet.questions.length, sheet.cases.length], [0, 0, 0]);
  assert.equal(sheet.reasons[0].text, 'В подозрительных схемах этот счёт не участвует.');
});

test('у счёта очень много переводов: в отчёте сто самых рискованных, и об этом сказано', () => {
  const many = Array.from(
    { length: MAX_ROWS + 30 },
    (_, i) =>
      pay(
        `2026-11-${String(1 + (i % 28)).padStart(2, '0')} ${String(9 + Math.floor(i / 28)).padStart(2, '0')}:10`,
        `P${i}`,
        'SHOP',
        5_000 + i));
  const sheet = account('SHOP', study(many));
  assert.equal(sheet.transfers.length, MAX_ROWS);
  assert.equal(sheet.more, 'Показаны 100 самых рискованных из 130. Остальные есть в таблице.');
});

const table = reasonsCsv(rows);
const AGE = 7, SCORE = 8, LEVEL = 9, WHY = 10; // номера колонок
const lines = table.slice(1).trimEnd().split('\r\n');

test('таблица: метка для Excel, все колонки и все переводы', () => {
  assert.equal(table[0], '\uFEFF');
  assert.equal(lines[0], 'операция;дата и время;откуда;куда;сумма;канал;город;возраст счёта;оценка;уровень;причины');
  assert.equal(lines.length, 1001);
  assert.equal(new Set(lines.slice(1).map(line => line.split(';')[0])).size, 1000);
});

test('таблица: от самых рискованных, оценки те же, что на экране', () => {
  const table = lines.slice(1).map(line => splitLine(line, ';').cells);
  const scores = table.map(cells => Number(cells[SCORE]));
  assert.equal(scores.length, 1000);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
  const byId = new Map(rows.map(row => [row.id, row.risk]));
  for (const cells of table) {
    const risk = byId.get(cells[0]);
    assert.equal(cells.length, 11);
    assert.equal(Number(cells[SCORE]), risk.score);
    assert.equal(cells[LEVEL], risk.level.name);
    assert.ok(cells[WHY].length > 10, cells[0]);
  }
});

test('таблица: дата, которую понимает Excel, сумма числом и причины одной фразой', () => {
  const line = lines.find(item => item.startsWith('T000743;'));
  assert.equal(line,
    'T000743;24.11.2026 11:52:47;ACC0158;ACC0148;476000;телефон;Актобе;1899;85;высокий;Отсюда пошёл след: 5 переводов друг за другом за 81 '
      + 'минуту. Сумма в 24 раза выше обычной для счёта: 476 000 ₸ вместо 19 460 ₸. Первый в файле перевод этому получателю');
});

test('таблица: точка с запятой, кавычки и формула в номере операции не ломают файл', () => {
  const risk = { score: 5, level: { name: 'низкий' }, reasons: [{ text: 'Обычная сумма' }] };
  const row = {
    time: Date.UTC(2026, 10, 24, 11, 52, 47), from: 'A', to: '+7 701', amount: 1500.5, channel: 'web', city: null,
    risk,
  };
  const [, ...both] = reasonsCsv([{ ...row, id: 'T;"1"' }, { ...row, id: '=1+1' }]).trimEnd().split('\r\n');
  const rest = ";24.11.2026 11:52:47;A;'+7 701;1500,5;сайт;;;5;низкий;Обычная сумма";
  assert.deepEqual(both.sort(), [`"T;""1"""${rest}`, `'=1+1${rest}`].sort());
});
