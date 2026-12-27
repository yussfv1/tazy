// Плохой файл не должен ломать приложение. Что лежит в каждом файле, написано в tests/files/README.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parseTime, readTransactions } from '../src/core/csv.js';
import { decodeFile } from '../src/core/table.js';
import { analyze } from '../src/core/analyze.js';
import { stamp } from '../src/core/words.js';

const FILES = new URL('./files/', import.meta.url);
const EXAMPLE = '../../data/transactions.csv';

/** Открываем так же, как приложение: сначала байты, потом текст, потом строки. */
const open = name => readTransactions(decodeFile(readFileSync(new URL(name, FILES))));
const ids = rows => rows.map(row => row.id).join(' ');
const amounts = rows => rows.map(row => row.amount);
const cities = rows => rows.map(row => row.city);

/** Текст для человека: по-русски, коротко и без следов кода. */
function readable(text) {
  assert.match(text, /[а-яё]{3}/i, `нет русских слов: ${text}`);
  assert.doesNotMatch(text, /undefined|null|NaN|Infinity|\[object|Error/, `видно код: ${text}`);
  assert.ok(text.length < 220, `слишком длинно: ${text}`);
}

// Файл прочитать нельзя совсем: одна понятная ошибка и ни одного перевода
const REFUSED = {
  'empty.csv': /Файл пустой/,
  'only-header.csv': /переводов нет/,
  'no-amount.csv': /не хватает колонок: amount\.$/,
  'picture.csv': /Это не CSV/,
  'excel-book.csv': /Это не CSV.*сохраните её как «CSV/,
  'utf-16.csv': /Это не CSV.*сохраните её как «CSV/,
  'all-bad.csv': /Ни одну строку/,
};

for (const [name, text] of Object.entries(REFUSED)) {
  test(`${name}: не открылся, причина понятна`, () => {
    const { rows, error } = open(name);
    assert.equal(rows.length, 0);
    assert.match(error, text);
    readable(error);
  });
}

// Файл непривычный, но все переводы в нём целые
const WHOLE = {
  'semicolon.csv': [12500, 7300, 49900, 3150, 21000],
  'windows-1251.csv': [12500, 7300, 49900, 3150, 21000],
  'date-dots.csv': [12500, 7300, 49900],
  'amount-spaces.csv': [49900, 1250000, 7300.5],
  'quotes.csv': [12500, 7300, 49900],
  'columns-mixed.csv': [12500, 7300],
  'one-row.csv': [12500],
  'to-self.csv': [12500, 7300, 310000],
  'tags-inside.csv': [12500, 7300, 49900],
};

for (const [name, expected] of Object.entries(WHOLE)) {
  test(`${name}: прочитан целиком`, () => {
    const { rows, problemCount, error } = open(name);
    assert.equal(error, null);
    assert.equal(problemCount, 0);
    assert.deepEqual(amounts(rows), expected);
  });
}

test('windows-1251.csv: русские буквы целые', () => {
  assert.deepEqual(cities(open('windows-1251.csv').rows), ['Актобе', 'Астана', 'Алматы', 'Актобе', 'Шымкент']);
});

test('date-dots.csv: день и месяц не перепутаны', () => {
  assert.deepEqual(open('date-dots.csv').rows.map(row => stamp(row.time)), [
    '2026-11-14 03:12:00', '2026-11-14 03:47:00', '2026-12-01 23:59:58',
  ]);
});

test('quotes.csv: запятая и кавычки внутри поля остались на месте', () => {
  assert.equal(open('quotes.csv').rows[1].city, 'Астана, ТЦ "Керуен"');
});

test('columns-mixed.csv: порядок колонок и большие буквы не мешают', () => {
  const [first, second] = open('columns-mixed.csv').rows;
  assert.deepEqual([first.from, first.to, first.channel, first.age], ['ACC0101', 'ACC0201', 'mobile', 640]);
  assert.equal(second.age, null, 'пустой возраст это «нет данных», а не ноль');
});

test('tags-inside.csv: чужая разметка остаётся обычным текстом', () => {
  assert.equal(open('tags-inside.csv').rows[0].city, '<img src=x onerror=alert(1)>');
});

test('one-sender.csv: 24 перевода с одного счёта', () => {
  const { rows } = open('one-sender.csv');
  const { summary, accounts } = analyze(rows);
  assert.deepEqual([rows.length, summary.accounts, accounts.get('ACC0101').out.length], [24, 25, 24]);
});

test('excel.csv: метка в начале, точка с запятой и пустой хвост не мешают', () => {
  const { rows, error } = open('excel.csv');
  assert.equal(error, null);
  assert.deepEqual(amounts(rows), [12500, 7300, 49900, 3150, 21000]);
});

// Часть строк плохая: хорошие прочитаны, про плохие сказано, в какой строке файла и что не так
const PARTLY = {
  'amount-bad.csv': {
    good: 'T000001',
    bad: { 3: /T000002.*«0»/, 4: /T000003.*«-49900»/, 5: /T000004.*«много»/, 6: /T000005.*сумм/ },
  },
  'bad-dates.csv': {
    good: 'T000001',
    bad: { 3: /«30\.02\.2026 10:05»/, 4: /«2026-11-14 25:47:32»/, 5: /«11\/14\/2026 1:20 PM»/, 6: /«вчера вечером»/ },
  },
  'repeated-id.csv': { good: 'T000001 T000002 T000003', bad: { 4: /T000002 уже встречался/ } },
  'no-receiver.csv': {
    good: 'T000001',
    bad: { 3: /T000002.*получателя/, 4: /T000003.*отправителя/, 5: /нет номера операции/ },
  },
};

for (const [name, { good, bad }] of Object.entries(PARTLY)) {
  test(`${name}: плохие строки названы, хорошие прочитаны`, () => {
    const { rows, problems, problemCount, error } = open(name);
    assert.equal(error, null);
    assert.equal(ids(rows), good);
    assert.equal(problemCount, Object.keys(bad).length);
    assert.deepEqual(problems.map(problem => String(problem.line)), Object.keys(bad));
    for (const { line, text } of problems) {
      assert.match(text, bad[line]);
      readable(text);
    }
  });
}

// Дальше «мозг»: он не падает ни на одном файле, и у каждой оценки есть объяснение
for (const name of [...readdirSync(FILES).filter(file => file.endsWith('.csv')), EXAMPLE]) {
  const { rows } = open(name);
  if (!rows.length) continue;
  test(`${name.split('/').at(-1)}: у каждого перевода и счёта есть оценка и причины`, () => {
    const { accounts } = analyze(rows);
    for (const { id, risk } of [...rows, ...accounts.values()]) {
      assert.ok(Number.isInteger(risk.score) && risk.score >= 0 && risk.score <= 100, `${id}: оценка ${risk.score}`);
      assert.ok(risk.reasons.length >= 1 && risk.reasons.length <= 3, `${id}: причин ${risk.reasons.length}`);
      for (const { text } of risk.reasons) readable(text);
    }
  });
}

test('файл организаторов прочитан без потерь', () => {
  const { rows, problemCount } = open(EXAMPLE);
  const { summary } = analyze(rows);
  assert.deepEqual([rows.length, problemCount, summary.accounts, summary.amount], [1000, 0, 205, 52570190]);
});

test('README.md рассказывает про каждый файл', () => {
  const list = readFileSync(new URL('README.md', FILES), 'utf8');
  for (const name of readdirSync(FILES).filter(file => file.endsWith('.csv')))
    assert.ok(list.includes(`\`${name}\``), `нет в списке: ${name}`);
});

// Эти поломки уже чинили (issue #10, #11 и #12). Тесты следят, чтобы они не вернулись
test('stray-quote.csv: лишняя кавычка не съедает следующие строки', () => {
  const { rows, problemCount } = open('stray-quote.csv');
  assert.equal(rows.length, 5);
  assert.equal(problemCount, 0);
});

test('cut-row.csv: обрезанная строка названа, а не прочитана как 499 ₸', () => {
  const { rows, problemCount } = open('cut-row.csv');
  assert.equal(ids(rows), 'T000001 T000002', `прочитаны ${ids(rows)}`);
  assert.equal(problemCount, 1);
});

test('extra-comma.csv: 49,900 без кавычек не превращается в 49 ₸', () => {
  const { rows, problemCount } = open('extra-comma.csv');
  assert.equal(ids(rows), 'T000001 T000002 T000004', `прочитаны ${ids(rows)}`);
  assert.equal(problemCount, 1);
});

test('dots-in-amount.csv: 49.900 это 49 900 ₸, а не 49,9 ₸', () => {
  assert.deepEqual(amounts(open('dots-in-amount.csv').rows), [12500, 49900]);
});

test('all-bad.csv: у каждой строки названа причина', () => {
  const { problems } = open('all-bad.csv');
  assert.deepEqual(problems.map(({ line }) => line), [2, 3, 4, 5, 6]);
  for (const { text } of problems) assert.match(text, /непонятная дата/);
});

test('amount-bad.csv: про ноль и минус не говорим «не похожа на число»', () => {
  for (const { line, text } of open('amount-bad.csv').problems)
    if (line < 5) assert.doesNotMatch(text, /не похожа на число/, text);
});

test('self-ring.csv: перевод самому себе не делает кольцо из двух счетов', () => {
  const titles = analyze(open('self-ring.csv').rows).cases.map(item => item.title);
  assert.equal(titles.length, 0, `вышло «${titles[0]}»`);
});

test('пояс времени: «Z» и «+03:00» переводим на время Казахстана, без пояса время уже местное', () => {
  const local = Date.UTC(2026, 10, 14, 15, 30);
  for (const text of [
    '2026-11-14 15:30:00', '2026-11-14T10:30:00Z', '2026-11-14T13:30+03:00', '2026-11-14T15:30:00+0500',
    '14.11.2026 15:30',
  ]) {
    assert.equal(parseTime(text), local, text);
  }
});
