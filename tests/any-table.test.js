// Обычные таблицы: русские названия колонок, дата отдельно от времени, нет номеров, города или канала.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { analyze } from '../src/core/analyze.js';
import { COLUMNS, aboutGaps, readTransactions } from '../src/core/csv.js';
import { countBy } from '../src/core/ledger.js';
import { decodeFile } from '../src/core/table.js';
import { keepIds } from '../src/core/unnamed.js';
import { channelName, stamp } from '../src/core/words.js';
import { reasonsCsv } from '../src/report/table.js';
import { checkPlain, checkTowns } from '../tools/check.mjs';
import { Guard } from '../tools/guard/guard.mjs';
import { placeOf } from '../tools/guard/place.mjs';

const { rows } = readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8')), result = analyze(rows);
const open = name => readTransactions(decodeFile(readFileSync(new URL(`./files/${name}`, import.meta.url))));
const table = (header, list, line) => [header, ...list.map(line)].join('\n');
const plain = ({ id, from, to, amount, channel, city, time }) => ({ id, from, to, amount, channel, city, time });
const kinds = ({ cases }) => Object.fromEntries(countBy(cases, 'kind'));

test('русские названия колонок и другой порядок: оценки те же, что у файла организаторов', () => {
  const text = table('Дата;Время;Счёт отправителя;Счёт получателя;Сумма, ₸;Город;Канал;Возраст счёта;Номер операции', rows, row => {
    const [date, clock] = stamp(row.time).split(' ');
    return [date.split('-').reverse().join('.'), clock, row.from, row.to, row.amount, row.city, channelName(row.channel), row.age, row.id].join(';');
  });
  const read = readTransactions(text);
  assert.equal(read.error, null);
  assert.deepEqual(read.absent, []);
  assert.deepEqual(analyze(read.rows).rows.map(row => [row.id, row.risk.score]), result.rows.map(row => [row.id, row.risk.score]));
});

test('только дата, отправитель, получатель и сумма: пропадает один «Телепорт», остальные схемы на месте', () => {
  const read = readTransactions(table('Дата и время,Откуда,Куда,Сумма', rows, row => [stamp(row.time), row.from, row.to, row.amount].join(',')));
  assert.deepEqual([read.rows.length, read.rows[0].id, read.problemCount], [1000, '№2', 0]);
  const { teleport, ...rest } = kinds(result);
  assert.equal(teleport, 4);
  assert.deepEqual(kinds(analyze(read.rows)), rest);
  assert.match(aboutGaps(read.absent), /^В файле нет колонок: номер операции, канал, город, возраст счёта\. .*«Телепорт» проверить нельзя/);
  assert.equal(aboutGaps([]), '');
});

test('в выдуманных городах четырёх колонок почти хватает, а зря пёс лает не чаще', () => {
  const plain = checkPlain(20), full = checkTowns(20);
  assert.ok(plain.recall > 0.9 && plain.recall < full.recall, `нашёл ${plain.recall}`);
  assert.ok(plain.extra <= full.extra, `зря ${plain.extra} вместо ${full.extra}`);
});

test('таблицу, которую пёс сохранил для Excel, он сам и открывает', () => {
  const read = readTransactions(reasonsCsv(result.rows));
  assert.equal(read.error, null);
  assert.deepEqual(read.rows.map(plain), rows.map(plain));
  assert.deepEqual(read.absent, []);
  // возраст счёта тоже сохраняем, иначе в открытой заново таблице часть оценок была бы другой
  assert.deepEqual(analyze(read.rows).rows.map(({ id, risk }) => [id, risk.score]), result.rows.map(({ id, risk }) => [id, risk.score]));
});

test('russian-names.csv и four-columns.csv: читаются целиком', () => {
  const russian = open('russian-names.csv'), four = open('four-columns.csv');
  assert.deepEqual([russian.error, russian.problemCount, four.error, four.problemCount], [null, 0, null, 0]);
  assert.deepEqual(russian.rows.map(({ channel }) => channel), ['mobile', 'mobile', 'mobile', 'atm', 'card']);
  assert.equal(stamp(russian.rows[0].time), '2026-11-24 11:52:00', 'дату и время взяли из двух колонок');
  assert.equal(analyze(russian.rows).cases[0].kind, 'chain');
  assert.deepEqual(four.rows.map(({ id }) => id), ['№2', '№3', '№4', '№5', '№6']);
});

test('в колонке «Дата» уже есть время: лишняя колонка «Время» не мешает', () => {
  const read = readTransactions('Дата;Время;Откуда;Куда;Сумма\n24.11.2026 11:52;5;А1;Б1;100\n24.11.2026 0:00;12:14;А1;Б1;200');
  assert.deepEqual(read.rows.map(({ time }) => stamp(time)), ['2026-11-24 11:52:00', '2026-11-24 12:14:00']);
});

test('каждая колонка в подсказке названа, а русские имена не повторяются', () => {
  const names = COLUMNS.flatMap(({ key, names: other }) => [key, ...other]);
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.every(name => name === name.toLowerCase().replaceAll('ё', 'е').replaceAll(' ', '_')), 'имена пишем так, как их видит table.js');
});

test('новые переводы дописали сверху: знакомые остаются при своих номерах, даже одинаковые', () => {
  const read = list => readTransactions(['Дата,Откуда,Куда,Сумма', ...list].join('\n')).rows;
  const old = ['2026-11-02 10:00,А1,Б1,500', '2026-11-02 10:00,А1,Б1,500', '2026-11-01 09:00,Б1,В1,300'], before = read(old);
  const now = keepIds(read(['2026-11-03 12:00,В1,А1,900', ...old]), before);
  assert.deepEqual(now.slice(0, 3).map(({ id }) => id), before.map(({ id }) => id));
  assert.equal(new Set(now.map(({ id }) => id)).size, 4);
});

test('папка с таблицами без номеров: одинаковый перевод считаем один раз, на старое не лаем', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'tazy-any-')), seen = [], barked = [], day = rows.findIndex(({ id }) => id === 'T000743');
  const save = (name, list) => writeFileSync(
    join(folder, name),
    table('Дата;Отправитель;Получатель;Сумма', [...list].reverse(), row => [stamp(row.time), row.from, row.to, row.amount].join(';'))
  );
  try {
    save('июнь.csv', rows.slice(0, day));
    const guard = new Guard(placeOf(folder), { on: { rows: news => seen.push(...news), bark: news => barked.push(...news), trouble: assert.fail } });
    assert.equal((await guard.start()).count, day);
    assert.match(guard.gaps, /номер операции/);
    save('июнь.csv', rows.slice(0, day + 1)); // новый перевод встал первой строкой, и все остальные сдвинулись
    await guard.look();
    save('июль.csv', rows.slice(day - 5, day + 2)); // шесть переводов уже были в первой таблице
    await guard.look();
    assert.deepEqual(seen.map(({ row }) => row.amount), [rows[day].amount, rows[day + 1].amount]);
    assert.ok(barked.length > 0 && barked.length < 3);
  } finally { rmSync(folder, { recursive: true }); }
});

test('сторож ждёт первую выписку и в пустой папке', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'tazy-empty-'));
  try {
    assert.deepEqual(await new Guard(placeOf(folder), { on: { trouble: assert.fail } }).start(), { count: 0, found: 0 });
  } finally { rmSync(folder, { recursive: true }); }
});
