// Глаза пса: читают номера счетов из файла и ничего больше.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reader } from '../src/eyes/read.js';
import { findShapes, toGray, toGrid } from '../src/eyes/shapes.js';

// Простой точечный шрифт: семь строк по пять точек
const FONT = {
  0: '01110 10001 10001 10001 10001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110',
  2: '01110 10001 00001 00110 01000 10000 11111',
  3: '11110 00001 00001 01110 00001 00001 11110', 6: '01110 10000 10000 11110 10001 10001 01110',
  8: '01110 10001 10001 01110 10001 10001 01110',
  A: '01110 10001 10001 11111 10001 10001 10001', C: '01110 10001 10000 10000 10000 10001 01110',
  T: '11111 00100 00100 00100 00100 00100 00100',
};
const DOT = 2, WIDE = 400, HIGH = 60;

/** Картинка с надписями: [текст, x, y], тёмным по светлому или наоборот. */
function paint(texts, { ink = 0, paper = 255, gap = 1 } = {}) {
  const data = new Uint8ClampedArray(WIDE * HIGH * 4).fill(paper);
  for (const [text, x, y] of texts)
    [
      ...text,
    ].forEach((letter, i) => FONT[letter]?.split(' ').forEach((line, row) => [...line].forEach((dot, column) => {
    if (dot === '0') return;
    for (let v = 0; v < DOT; v++) for (let u = 0; u < DOT; u++) {
      const at = ((y + row * DOT + v) * WIDE + x + i * (5 + gap) * DOT + column * DOT + u) * 4;
      data[at] = data[at + 1] = data[at + 2] = ink;
    }
  })));
  return { data, width: WIDE, height: HIGH };
}

const letters = Object.keys(FONT).map(letter => {
  const picture = toGray(paint([[letter, 20, 20]]));
  return { letter, ...toGrid(picture, findShapes(picture).find(shape => shape.dark)) };
});
const set = { height: 14, letters }, samples = { all: [set], closer: () => [set] };
const read = reader(['ACC0162', 'ACC0218', 'ACC0011'], samples);
const ids = image => read(image).map(item => item.id).sort();

test('читает номера счетов из файла, тёмные на светлом и светлые на тёмном', () => {
  const texts = [['ACC0162', 10, 5], ['ACC0218', 200, 5], ['ACC0011', 10, 35]];
  assert.deepEqual(ids(paint(texts)), ['ACC0011', 'ACC0162', 'ACC0218']);
  assert.deepEqual(ids(paint(texts, { ink: 235, paper: 30 })), ['ACC0011', 'ACC0162', 'ACC0218']);
});

test('счета, которого нет в файле, и другой текст не замечает', () => {
  assert.deepEqual(ids(paint([['ACC0168', 10, 5], ['T000162', 200, 5], ['ACC01628', 10, 35]])), []);
});

test('слипшиеся знаки разделяет', () => {
  assert.deepEqual(ids(paint([['ACC0162', 10, 5]], { gap: 0 })), ['ACC0162']);
});

test('номер с чёрточкой или пробелами внутри тоже читает', () => {
  const own = reader(['ACC-0162', 'ACC 0218 A16'], samples);
  const found = own(paint([['ACC-0162', 10, 5], ['ACC 0218 A16', 200, 5], ['ACC-0168', 10, 35]]))
    .map(item => item.id)
    .sort();
  assert.deepEqual(found, ['ACC 0218 A16', 'ACC-0162']);
});

test('говорит, в каком месте картинки увидел счёт', () => {
  const [{ x, y, height }] = read(paint([['ACC0218', 200, 35]]));
  assert.deepEqual([x, y, height], [200, 35, 14]);
});

test('на пустой картинке ничего не выдумывает', () => {
  assert.deepEqual(ids(paint([])), []);
});
