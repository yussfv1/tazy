// Числа словами: «счёт сто шестьдесят два» → «счёт 162». Вслух номера говорят так, и не каждый браузер запишет их цифрами.
const ONES = ['ноль ноля нуль нуля', 'один одна одну одно одного одной', 'два две двух', 'три трех', 'четыре четырех', 'пять пяти',
  'шесть шести', 'семь семи', 'восемь восьми', 'девять девяти', 'десять десяти', 'одиннадцать одиннадцати', 'двенадцать двенадцати',
  'тринадцать тринадцати', 'четырнадцать четырнадцати',
  'пятнадцать пятнадцати', 'шестнадцать шестнадцати', 'семнадцать семнадцати', 'восемнадцать восемнадцати', 'девятнадцать девятнадцати'];
const TENS = ['двадцать двадцати', 'тридцать тридцати', 'сорок сорока', 'пятьдесят пятидесяти', 'шестьдесят шестидесяти', 'семьдесят семидесяти',
  'восемьдесят восьмидесяти', 'девяносто девяноста'];
const HUNDREDS = ['сто ста', 'двести двухсот', 'триста трехсот', 'четыреста четырехсот', 'пятьсот пятисот', 'шестьсот шестисот', 'семьсот семисот',
  'восемьсот восьмисот', 'девятьсот девятисот'];
const ORDER = ['перв', 'втор', 'трет', 'четверт', 'пят', 'шест', 'седьм', 'восьм', 'девят', 'десят', 'одиннадцат', 'двенадцат',
  'тринадцат', 'четырнадцат', 'пятнадцат', 'шестнадцат', 'семнадцат', 'восемнадцат', 'девятнадцат', 'двадцат', ...Array(9), 'тридцат'];
const ENDING = /^(ый|ой|ий|ое|ье|ая|ья|ого|ьего|ому|ьему|ым|ьим|ом|ьем|ую|ью|ей|ьей)$/;

const VALUE = new Map([[ONES, 1, 0], [TENS, 10, 2], [HUNDREDS, 100, 1]]
  .flatMap(([list, step, from]) => list.flatMap((forms, i) => forms.split(' ').map(form => [form, (i + from) * step]))));
// Одно короткое число заменяем только рядом с такими словами. «Почему один кружок красный» должно остаться как есть
const BEFORE = /^(сч[её]т[а-я]{0,3}|дел[оауе]|групп[ауые]|перевод[а-я]{0,2}|операци[а-я]{0,2}|номер)$/;
const AFTER = /^(тысяч|миллион|млн|лям|дн[яей]|день|суток)/;

const plain = word => word.toLowerCase().replaceAll('ё', 'е');

/** «пятое», «двадцатого» → 5, 20. Обычное слово → 0. */
export function orderOf(word) {
  const text = plain(word);
  return ORDER.findIndex(stem => stem && text.startsWith(stem) && ENDING.test(text.slice(stem.length))) + 1;
}

/** Заменяем в тексте числа словами на цифры, остальное не трогаем. */
export function digits(text) {
  const parts = text.split(/(\p{L}+)/u); // на нечётных местах слова, на чётных всё, что между ними
  const valueOf = i => VALUE.get(plain(parts[i] ?? '')), near = i => plain(parts[i] ?? ''), gap = i => /^[\s-]*$/.test(parts[i] ?? 'x');
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    const run = [];
    if (i % 2) for (let j = i; valueOf(j) !== undefined && (j === i || gap(j - 1)); j += 2) run.push(valueOf(j));
    const found = run.length ? numberOf(run, orderOf(parts[i + run.length * 2] ?? '')) : null;
    const lonely = found?.size === 1 && found.value < 20 && !BEFORE.test(near(i - 2)) && !AFTER.test(near(i + 2));
    if (!found || lonely) { out += parts[i]; continue; }
    out += found.text ?? found.value;
    i += (found.size - 1) * 2;
  }
  return out;
}

/** Складываем слова подряд: сотни, десятки, единицы. По одной цифре тоже можно: «ноль один шесть два». order: порядковое слово после них. */
function numberOf(run, order) {
  const oneByOne = (run.length > 2 || run[0] === 0) && run.every(value => value < 10);
  if (oneByOne) return { text: run.join(''), value: Number(run.join('')), size: run.length };
  let value = 0, size = 0, room = 1000;
  for (const next of run) {
    if (!next || next >= room) break;
    value += next; size++;
    room = next >= 100 ? 100 : next >= 20 ? 10 : 0;
  }
  if (order && order < room && size === run.length) return { value: value + order, size: size + 1 };
  return size ? { value, size } : null;
}

/** «5», «21 е», «пятого» → число. size: сколько слов оно заняло. */
export function numberAt(words, i) {
  const word = words[i] ?? '';
  if (/^\d+$/.test(word)) return { value: Number(word), size: ['го', 'е', 'ое', 'му', 'й', 'я'].includes(words[i + 1]) ? 2 : 1 };
  if (/^последн/.test(word)) return { value: -1, size: 1 };
  const order = orderOf(word);
  return order ? { value: order, size: 1 } : null;
}
