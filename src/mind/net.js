// Маленькая нейросеть, которая понимает, о чём спросил человек. Мы обучили её сами: npm run teach.
// Она работает прямо в приложении, поэтому вопрос никуда не уходит и интернет не нужен.
// Сеть выбирает только тему. Сам ответ собирают из посчитанных чисел другие файлы, поэтому выдумать факт она не может.
//
// Как устроена: слова режем на кусочки по 3–5 букв, у каждого кусочка есть WIDTH чисел. Их среднее показывает смысл вопроса,
// а последний слой смотрит, на какую тему этот смысл похож больше всего.

import { FILLERS, plainTalk } from './slang.js';

export const PIECES = 8192, WIDTH = 28;

const SHORT = 3, LONG = 5;
// вежливые слова тему не меняют
const POLITE = new Set(['пожалуйста', 'пожалуста', 'плиз', 'плз', 'слушай', 'послушай', 'подскажи', 'скажи', 'будь', 'добр', 'добра']);

/** Вопрос по словам. Числа и номера счетов заменяем одним словом: сети важно, что номер есть, а не какой он. */
export function wordsOf(text) {
  const words = plainTalk(text).toLowerCase().replaceAll('ё', 'е').split(/[^\p{L}\d]+/u).filter(Boolean)
    .map(word => (!/\d/.test(word) ? word : /\p{L}/u.test(word) ? 'номер' : 'число'));
  const main = words.filter(word => !POLITE.has(word) && !FILLERS.has(word));
  return main.length ? main : words;
}

/** Номер ячейки для кусочка слова. Разные кусочки изредка попадают в одну ячейку, это не страшно. */
function cellOf(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash ^ (hash >>> 15)) >>> 0 & PIECES - 1;
}

/** Все кусочки вопроса: слова целиком, их части и пары соседних слов. Опечатка портит только часть кусочков, поэтому сеть её переживает. */
export function piecesOf(words) {
  const cells = [];
  words.forEach((word, i) => {
    const framed = `<${word}>`;
    cells.push(cellOf(framed));
    for (let size = SHORT; size <= LONG; size++) for (let at = 0; at
      + size <= framed.length; at++) if (size < framed.length) cells.push(cellOf(framed.slice(at, at + size)));
    if (i) cells.push(cellOf(`${words[i - 1]} ${word}`));
  });
  return cells;
}

/** Проход по сети. input: числа кусочков, output и bias: последний слой. Возвращает уверенность в каждой теме, вместе они дают 1. */
export function forward({ input, output, bias }, cells) {
  const middle = new Float64Array(WIDTH);
  for (const cell of cells) for (let k = 0; k < WIDTH; k++) middle[k] += input[cell * WIDTH + k] / cells.length;
  const scores = Float64Array.from(bias, (start, topic) => {
    let sum = start;
    for (let k = 0; k < WIDTH; k++) sum += middle[k] * output[topic * WIDTH + k];
    return sum;
  });
  const top = Math.max(...scores), parts = scores.map(score => Math.exp(score - top)), all = parts.reduce((sum, part) => sum + part, 0);
  return { middle, shares: parts.map(part => part / all) };
}

/** Обученная сеть лежит в weights.js сжатой: каждое число занимает один байт. */
export function unpack({ topics, input, output, bias, scale, starts = '' }) {
  const bytes = text => Int8Array.from(atob(text), letter => letter.charCodeAt(0) << 24 >> 24);
  const grow = (text, by) => Float32Array.from(bytes(text), value => value * by);
  return {
    topics, starts: new Set(starts.split(' ')), input: grow(input, scale.input), output: grow(output, scale.output), bias: grow(bias, scale.bias),
  };
}

/** Начало слова. По нему видно, встречалось ли слово на уроках хоть в какой-нибудь форме. */
export const startOf = word => word.slice(0, 4);
/** Ни одного знакомого слова: «фывапр». Сеть всё равно назвала бы какую-нибудь тему, поэтому её не спрашиваем. */
export const isNoise = (text, { starts }) => !wordsOf(text).some(word => starts.has(startOf(word)));

/** На какие темы похож вопрос: [{ topic, share }], самая похожая первой. share от 0 до 1. */
export function guess(text, net) {
  const cells = piecesOf(wordsOf(text));
  if (!cells.length) return [{ topic: 'other', share: 1 }];
  const { shares } = forward(net, cells);
  return net.topics.map((topic, i) => ({ topic, share: shares[i] })).sort((a, b) => b.share - a.share);
}
