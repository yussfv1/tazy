// Числа в текстах для жюри совпадают с тем, что считает пёс.
// Поменяли «мозг», и тест назовёт файл и строку, которую надо поправить.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { decodeFile, readTransactions } from '../src/core/csv.js';
import { nameOf } from '../src/core/signs/index.js';
import { day, money, plural } from '../src/core/words.js';
import { addUp, checkTown } from '../src/fox/check.js';

const file = path => new URL(`../${path}`, import.meta.url);
const plain = text => String(text).replace(/[\u00A0\u202F]/g, ' ');
const has = (path, text) => assert.ok(plain(readFileSync(file(path), 'utf8')).includes(plain(text)), `${path}: теперь должно быть «${plain(text)}»`);
const line = (...cells) => `| ${cells.join(' | ')} |`;
const percent = share => `${(share * 100).toFixed(1).replace('.', ',')}%`;
const towns = hard => addUp(Array.from({ length: 60 }, (_, i) => checkTown(5000 + i, { hard })));

const { rows, cases, groups, summary } = analyze(readTransactions(decodeFile(readFileSync(file('data/transactions.csv')))).rows);
const usual = towns(false), careful = towns(true);
const score = id => rows.find(row => row.id === id).risk.score;

test('docs/data.md: все дела с теми же оценками и суммами', () => {
  assert.equal(cases.length, 27);
  for (const item of cases) has('docs/data.md', line(item.number, item.score, item.title, item.when, money(item.amount)));
});

test('таблица схем в docs/data.md и docs/pdf.md', () => {
  for (const kind of new Set(cases.map(item => item.kind))) {
    const same = cases.filter(item => item.kind === kind), count = same.reduce((sum, item) => sum + item.rows.length, 0);
    for (const path of ['docs/data.md', 'docs/pdf.md']) has(path, line(nameOf(kind), same.length, count));
  }
  for (const path of ['docs/data.md', 'docs/pdf.md']) has(path, `тревог ${summary.suspicious}`);
});

test('примеры операций в docs/pdf.md', () => {
  has('docs/pdf.md', `у T000744 оценка ${score('T000744')}`);
  for (const [id, city] of [['T000178', 'Актобе'], ['T000181', 'Алматы']]) {
    const row = rows.find(item => item.id === id);
    for (const cells of [[row.to], [row.from, row.to]]) has(cells.length > 1 ? 'docs/data.md' : 'docs/pdf.md', line(id, ...cells, money(row.amount), city, score(id)));
  }
});

test('docs/pdf.md: пример группы', () => {
  const { cases: linked } = groups.find(({ shared }) => shared.some(({ id }) => id === 'ACC0188'));
  assert.deepEqual(linked.map(item => item.kind), ['night', 'ring']);
  has('docs/pdf.md', `ACC0188 есть и в ночной серии ${day(linked[0].start)}, и в кольце ${day(linked[1].start)}`);
});

test('docs/pdf.md: проверка на 60 городах', () => {
  has('docs/pdf.md', line('Пёс нашёл', ...[usual, careful].map(sum => `${sum.found} (${percent(sum.recall)})`)));
  has('docs/pdf.md', line('Ложных тревог', usual.extra, careful.extra));
  has('docs/pdf.md', line('Тревог по делу', percent(usual.precision), percent(careful.precision)));
});

test('docs/pdf.md: где пёс ошибается', () => {
  has('docs/pdf.md', `из ${plural(usual.extra, 'ложной тревоги', 'ложных тревог', 'ложных тревог')} ${usual.traps['обычный перевод']} пришлись на обычные переводы`);
  has('docs/pdf.md', `нашёл ${plural(careful.kinds['цепочка'].found, 'перевод', 'перевода', 'переводов')} из цепочек, а было ${careful.kinds['цепочка'].all}`);
  has('docs/pdf.md', `Нашёл ${usual.kinds['телепорт'].found} из ${usual.kinds['телепорт'].all}`);
  has('docs/pdf.md', `нашёл ${usual.kinds['скачок'].found} из ${usual.kinds['скачок'].all} скачков`);
});

test('README.md: последняя проверка', () => {
  has('README.md', `нашёл ${percent(usual.recall)} подозрительных переводов, ложных тревог ${usual.extra} на 73 тысячи`);
  has('README.md', `находит в ${percent(careful.recall)} случаев`);
});
