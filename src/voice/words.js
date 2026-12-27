// Текст ответа → слова, как их произносят: «450 000 ₸» это «четыреста пятьдесят тысяч тенге», «ACC0162» это «сто шестьдесят два».
// Голос пса записан заранее, и pieces.js подбирает записи по этим словам. Поэтому здесь важны и род, и падеж.
import { byCount } from '../core/words.js';

const SMALL = {
  // именительный: «пять минут», родительный: «от пяти человек»
  is: ['ноль', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать', 'двенадцать', 'тринадцать',
    'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'],
  of: ['нуля', 'одного', 'двух', 'трёх', 'четырёх', 'пяти', 'шести', 'семи', 'восьми', 'девяти', 'десяти', 'одиннадцати', 'двенадцати', 'тринадцати',
    'четырнадцати', 'пятнадцати', 'шестнадцати', 'семнадцати', 'восемнадцати', 'девятнадцати'],
};
const TENS = {
  is: ['двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'],
  of: ['двадцати', 'тридцати', 'сорока', 'пятидесяти', 'шестидесяти', 'семидесяти', 'восьмидесяти', 'девяноста'],
};
const HUNDREDS = ['сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
const DATES = ['', 'первого', 'второго', 'третьего', 'четвёртого', 'пятого', 'шестого', 'седьмого', 'восьмого', 'девятого', 'десятого',
  'одиннадцатого', 'двенадцатого', 'тринадцатого', 'четырнадцатого', 'пятнадцатого', 'шестнадцатого', 'семнадцатого', 'восемнадцатого',
  'девятнадцатого', 'двадцатого'];
const TENTHS = ['', 'одна десятая', 'две десятых', 'три десятых', 'четыре десятых', 'пять десятых', 'шесть десятых', 'семь десятых', 'восемь десятых',
  'девять десятых'];
const SCALES = [[1e9, ['миллиард', 'миллиарда', 'миллиардов']], [1e6, ['миллион', 'миллиона', 'миллионов']], [1000, ['тысяча', 'тысячи', 'тысяч']]];
const MONTH = '(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)';
// «одну минуту», «одна тревога», «одно дело»
const GENDER = [
  [/^(минуту|секунду|тревогу|группу|карту|тысячу)$/, 'одну'], [/^(минут|секунд|тревог|групп|карт|тысяч|част)/, 'одна'], [/^дел/, 'одно'],
];

const GIVEN = { одного: 'одному', двух: 'двум', трёх: 'трём', четырёх: 'четырём' }; // «по трём счетам», а с пяти как «от пяти»

/** 1–99 словами. next: слово после числа, от него зависит «один» или «одна». */
function below100(value, next, form) {
  const units = value < 20 ? value : value % 10, tens = value < 20 ? [] : [TENS[form][Math.floor(value / 10) - 2]];
  if (value && !units) return tens;
  const female = GENDER.find(([word]) => word.test(next))?.[1];
  if (form === 'is' && female && units === 1) return [...tens, female];
  return [...tens, form === 'is' && female && female !== 'одно' && units === 2 ? 'две' : SMALL[form][units]];
}

/** Целое число словами. form: is «пять», of «пяти» (только до ста), what «получил двадцать одну тысячу». */
export function numberWords(value, next = '', form = 'is') {
  if (value < 100) return below100(value, next, form === 'of' ? 'of' : 'is');
  const words = [];
  let left = value;
  for (const [size, names] of SCALES) {
    const count = Math.floor(left / size), name = byCount(count, ...names).replace(/^тысяча$/, form === 'what' ? 'тысячу' : 'тысяча');
    if (count) words.push(...(count > 1 || words.length ? numberWords(count, name) : []), name); // «тысяча», а не «одна тысяча»
    left %= size;
  }
  if (left >= 100) words.push(form === 'of' && left < 200 ? 'ста' : HUNDREDS[Math.floor(left / 100) - 1]);
  return left % 100 ? [...words, ...below100(left % 100, next, form === 'of' ? 'of' : 'is')] : words;
}

/** Длинную сумму на слух не поймать, поэтому округляем: 22 513 020 → «примерно 22 миллиона 500 тысяч». Точная стоит на экране. */
export function rounded(sum) {
  const step = sum >= 1e6 ? 1e5 : sum >= 1e5 ? 1000 : sum >= 1e4 ? 100 : 1, near = Math.round(sum / step) * step;
  return { near, exact: near === sum };
}

/** Номер счёта: хватит последних цифр. 0162 → «сто шестьдесят два», 1204 → «двенадцать ноль четыре». Без цифр номер не читаем. */
export function idWords(id) {
  const digits = (String(id).match(/\d+/g) ?? []).sort((a, b) => b.length - a.length)[0]?.replace(/^0+(?=\d)/, '').slice(-4) ?? '';
  if (digits.length < 4) return digits ? numberWords(Number(digits)) : [];
  return [digits.slice(0, 2), digits.slice(2)].flatMap(pair => (pair[0] === '0' ? ['ноль', SMALL.is[pair[1]]] : numberWords(Number(pair))));
}

const clockWords = (hours, minutes) => [
  ...numberWords(Number(hours)), ...(minutes < 10 ? ['ноль', SMALL.is[Number(minutes)]] : numberWords(Number(minutes))),
];
const dateWords = date => (date <= 20 ? [DATES[date]] : date === 30 ? ['тридцатого'] : [TENS.is[Math.floor(date / 10) - 2], DATES[date % 10]]);

/** 2,5 → «два с половиной», 1,3 → «один и три десятых» */
function broken(whole, part, next) {
  const words = numberWords(Number(whole), next);
  return part === '0' ? words : part === '5' ? [...words, 'с', 'половиной'] : [...words, 'и', ...TENTHS[part].split(' ')];
}

const FOREIGN = [
  [/PDF/g, 'пэ дэ эф'], [/CSV/g, 'си эс ви'], [/IBAN/g, 'айбан'], [/KZ/g, 'ка зет'], [/Kaspi/g, 'Каспи'], [/eGov Mobile/g, 'е гов мобайл'],
  [/eGov(\.kz)?/g, 'е гов'], [/Enigma/g, 'Энигма'], [/Chrome/g, 'Хром'], [/Edge/g, 'Эдж'], [/Safari/g, 'Сафари'], [/СМС/g, 'эсэмэс'],
];
/** Обороты, которые на слух проще: «около 5 000 ₸» → «примерно 5000 тенге», «без 3%» → «минус 3%». */
const EASIER = [
  [/₸/g, 'тенге'], [/ (?:за|по) \d+–\d+ \p{L}+(?: \d{4})?/gu, ''], [/ за \d+ \p{L}+ \d{4}(?: – \d+ \p{L}+ \d{4})?/gu, ''],
  [new RegExp(`(${MONTH}) \\d{4}`, 'g'), '$1'],
  [/(^|[\s,:])[Оо]т (\d+) тенге/g, '$1$2 тенге и больше'], [/(^|[\s,:])[Дд]о (\d+) тенге/g, '$1$2 тенге и меньше'],
  [/около (?=\d+:\d\d)/g, 'примерно в '], [/около (?=\d)/g, 'примерно '], [/без (?=\d)/g, 'минус '], [/ вместо (?=\d)/g, ', а обычно '],
  // «с 10 по 11 ноября» вслух «с десятого до одиннадцатого»: форма у обоих чисел одна
  [new RegExp(`([Сс]) (\\d{1,2}) по (?=\\d{1,2} ${MONTH})`, 'g'), (_, from, date) => `${from} ${dateWords(Number(date)).join(' ')} до `],
  [new RegExp(`([Сс] \\d{1,2} ${MONTH}) по (?=\\d{1,2} ${MONTH})`, 'g'), '$1 до '],
  [/с (\d+):00 до (\d+):00/g, (_, from, to) => `с ${from} до ${to} часов`], // «с 14:00 до 15:00» это «с четырнадцати до пятнадцати часов»
  [/ из (?!100(?!\d))(?=\d{3})/g, ', а всего '], // «12 из 102» → «двенадцать, а всего сто два», но «88 из 100» это «из ста»
  [/→/g, 'на'], [/(\d) ч(?= |$|[.,])/g, '$1 часов'], [/(\d) мин(?= |$|[.,])/g, '$1 минут'], [/(\d) км(?= |$|[.,])/g, '$1 километров'],
];
const FIX = { часов: ['час', 'часа', 'часов'], минут: ['минуту', 'минуты', 'минут'], километров: ['километр', 'километра', 'километров'] };

// номер счёта, часы, день перед месяцем, дробь, число, слово, конец предложения, пауза, кавычка
const PIECE = new RegExp([
  '\u0001[^\u0001]*\u0001', '(\\d{1,2}):(\\d\\d)', `(\\d{1,2})(?= ${MONTH})`, '(\\d+),(\\d)(%?)', '(\\d+)(%?)', '([\\p{L}]+(?:-\\p{L}+)*)',
  '([.!?…])', '([,;:–—])', '([«»])',
].join('|'), 'gu');

/**
 * @param {string} text ответ, как он написан на экране
 * @param {(text: string) => { text: string, id: boolean }[]} split режет ответ на обычный текст и номера счетов из файла
 * @returns {{ word: string, before: string, mark: string, number: boolean }[][]} предложения. mark: знаки после слова, по ним голос поднимается
 *   или падает, before: открытая кавычка перед словом
 */
export function spoken(text, split = plainIds) {
  const parts = split(text.replace(/[\u00A0\u202F]/g, ' ')).flatMap(part => (part.id ? part : plainIds(part.text))); // номер бывает и не из файла
  let line = parts.map(part => (part.id ? `\u0001${part.text}\u0001` : part.text)).join('');
  line = line.replace(/(\d) (?=\d{3}(?!\d))/g, '$1');
  for (const [from, to] of [...FOREIGN, ...EASIER]) line = line.replace(from, to);
  const sentences = [[]], last = () => sentences.at(-1).at(-1);
  let before = '';
  const add = (words, number = false) => {
    for (const word of words) { sentences.at(-1).push({ word: word.toLowerCase(), before, mark: '', number }); before = ''; }
  };
  for (const found of line.matchAll(PIECE)) {
    const [all, hours, minutes, date, whole, part, share, count, percent, word, stop, pause, quote] = found;
    const rest = line.slice(found.index + all.length), next = /^ (\p{L}+)/u.exec(rest)?.[1] ?? '';
    if (all[0] === '\u0001') {
      addId(all.slice(1, -1), sentences.at(-1), add);
      if (/^ \d/.test(rest) && last()) last().mark = ','; // «на счёт 170, 85 000 ₸», иначе два числа сольются в одно
    }
    else if (hours) add(clockWords(hours, minutes), true);
    else if (date) add(dateWords(Number(date)), true);
    else if (whole) { add(broken(whole, part, next), true); if (share) add([part === '0' ? byCount(Number(whole), ...PERCENT) : 'процента']); }
    else if (count) addCount(Number(count), { next, percent, prior: last()?.word ?? '', place: PLACE.test(rest) }, add);
    else if (word) add([fixed(line.slice(Math.max(0, found.index - 14), found.index), word)]);
    else if (quote === '«') before = quote;
    else if (last()) {
      last().mark += stop ?? pause ?? quote;
      if (stop) sentences.push([]);
    }
  }
  return sentences.filter(list => list.length);
}
/** Число словами в нужном падеже. next и prior: слова вокруг, по ним падеж и видно. */
function addCount(count, { next, percent, prior, place }, add) {
  const { near, exact } = next === 'тенге' ? rounded(count) : { near: count, exact: true };
  if (!exact && !/^(на|в|примерно)$/.test(prior)) add(['примерно'], true);
  const given = /(ам|ям|еку)$/.test(next), of = near <= 100 && (given || place || OF.test(prior));
  const said = numberWords(near, percent ? '' : fixed(`${count} `, next), of ? 'of' : exact && TAKES.test(prior) ? 'what' : 'is');
  add(given ? said.map(word => GIVEN[word] ?? word) : said, true);
  if (percent) add([byCount(near, ...PERCENT)]);
}
const PERCENT = ['процент', 'процента', 'процентов'];
/** После этих слов говорят «одну тысячу», а не «одна тысяча». */
const TAKES = /^(на|за|через|в|(отправ|получ|собр|прин|внес|внёс|присл|разд|верн|провер|запл|слож)\p{L}*)$/u;
/** А после этих число стоит в родительном падеже: «от пяти человек», «моложе тридцати дней». */
const OF = /^(от|у|до|из|с|при|моложе|владельц\p{L}*)$/u;
/** И здесь тоже: «в двух городах», «на шестидесяти выдуманных городах». */
const PLACE = /^ (?:\p{L}+[ыи]х )?\p{L}+(?:ах|ях)(?!\p{L})/u;
/** «2 ч» превратили в «2 часов», здесь ставим правильно: «2 часа», но «до двух часов» и «до одного часа». */
function fixed(before, word) {
  const [, prior = '', count] = /(?:(\p{L}+) )?(\d+) $/u.exec(before) ?? [];
  if (!FIX[word] || !count) return word;
  if (!OF.test(prior)) return byCount(Number(count), ...FIX[word]);
  return FIX[word][byCount(Number(count), 1, 2, 2)];
}

/** Номер счёта и слово «счёт» в нужном падеже перед ним, если его в тексте нет: «между счетами пять и восемь», «у счёта пять». */
function addId(id, sentence, add) {
  const words = idWords(id), prior = sentence.at(-1)?.word ?? '', pair = prior === 'и' && sentence.some(({ word }) => word === 'счетами');
  if (!words.length) return;
  if (!sentence.at(-1)?.number && !pair && !/^(сч[её]т|перевод|операци)/.test(prior))
    add([prior === 'между' ? 'счетами' : /^(со|владельц.*|у|от|с|до|из)$/.test(prior) ? 'счёта' : /^(по|к)$/.test(prior) ? 'счёту' : 'счёт']);
  add(words, true);
}

/** Номера, которых нет в файле, узнаём по виду: заглавные буквы и цифры, «ACC0162». */
const plainIds = text => text.split(/((?<![\p{L}\d])[A-ZА-Я]{1,4}\d+(?![\p{L}\d]))/u).map((part, i) => ({ text: part, id: i % 2 === 1 }));
