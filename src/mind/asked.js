// О чём спросили: находим в вопросе счета, переводы, дела, дни, города и суммы из открытого файла.
// Понимает и «ACC0162», и «счёт 162», и «пятое дело», и «больше 500 тысяч»: вслух номера произносят именно так.
import { twins } from '../core/search.js';
import { sniff } from '../dog/sniff.js';
import { isDate, monthAt, periodOf } from './days.js';
import { numberAt } from './numbers.js';
import { LESS, MORE, UNIT, sumsOf } from './sums.js';

const NOUNS = {
  account: /^(сч[её]т[а-я]{0,3}|клиент[а-я]{0,2}|acc|асс)$/,
  row: /^(перевод[а-я]{0,2}|операци[а-я]{0,2}|транзакци[а-я]{0,2}|плат[её]ж[а-я]{0,2})$/,
  case: /^(дел[оауе]|делом|случа[йяюе]|случаем)$/, group: /^групп[ауые]$/ };
const MEASURE = /^(тенге|тг|руб|доллар|евро|процент|раз|минут|час|дн[яей]|день|год|лет|человек|перевод|операци)/;
const KINDS = {
  chain: /^цепоч/, ring: /^(кольц|колец)/, diamond: /^ромб/, collector: /^сборщик/, split: /^(дробл|смурф)/, fan: /^веер/, night: /^ночн\p{L}+$/u,
  teleport: /^телепорт/, bait: /^нажив/, pyramid: /^пирамид/, copy: /^копирк/, double: /^дубл/, swap: /^подмен/, exchange: /^обменник/,
  pack: /^ста[яеию]$/, path: /^троп/, amount: /^скач(ок|к)/,
};
const NIGHT = /^ноч(ь|ью|и|ам|н\p{L}+)$/u;

/** Слова и числа вопроса по отдельности: «ACC0162» → «acc», «0162» */
const split = text => text.toLowerCase().replaceAll('ё', 'е').replace(/(\d)[ \u00A0](?=\d{3}(?!\d))/g, '$1').match(/\d+(?:[.,]\d+)?|\p{L}+/gu) ?? [];

/**
 * @returns {{ accounts: string[], rows: object[], cases: object[], groups: object[], strangers: string[], one: { type, id }|null,
 *   period: { from, to, title }|null, night: boolean, city: string|null, channel: string|null, kind: string|null,
 *   min: number, max: number, over: boolean, under: boolean, bare: boolean }}
 * over и under: сама сумма min или max не подходит, «больше 5000» это уже не 5000
 * one: если спросили ровно про одно. bare: в вопросе только номер и больше ничего
 */
export function askedAbout(text, result) {
  const words = split(text), found = sniff(text, result), { cases, groups } = result;
  const accounts = new Set(found.accounts), rows = new Set(found.rows), strangers = [...found.strangers, ...lostRows(text, result)];
  const spoken = { account: new Set(), row: new Set(), case: new Set(), group: new Set() };
  for (const type of Object.keys(NOUNS)) for (const number of numbersNear(words, NOUNS[type])) spoken[type].add(number);
  // в вопросе одно число и всё: короткое это номер дела, длинное это счёт
  if (words.length === 1 && /^\d{1,4}$/.test(words[0])) spoken[Number(words[0]) > cases.length ? 'account' : 'case'].add(Number(words[0]));
  else if (!Object.values(spoken).some(({ size }) => size) && tails(result).accounts.get(lonely(words))) spoken.account.add(lonely(words));

  for (const id of [...tail(words, result), ...[...spoken.account].map(number => tails(result).accounts.get(number))]) if (id) accounts.add(id);
  if (!found.rows.length) for (const number of spoken.row) { const row = tails(result).rows.get(number); if (row) rows.add(row); }
  const pick = (list, numbers) => [...numbers].map(number => (number < 0 ? list.at(-1) : list.find(item => item.number === number))).filter(Boolean);
  const asked = { accounts: [...accounts], rows: [...rows], cases: pick(cases, spoken.case), groups: pick(groups, spoken.group), strangers };
  if (!rows.size) for (const number of lostNumbers(words)) strangers.push(`операция ${number}`);
  for (const number of spoken.case) if (number > cases.length) strangers.push(`дело ${number}`);
  for (const number of spoken.group) if (number > groups.length) strangers.push(`группа ${number}`);
  for (const number of spoken.account) if (number < 10_000 && !tails(result).accounts.has(number)) strangers.push(`счёт ${number}`);
  const names = [...accounts, ...found.rows.map(({ id }) => id)].map(id => twins(id.toLowerCase()));
  const bare = words.every(word => /\d/.test(word) || word.length < 2 || names.some(name => name.includes(twins(word))));
  return {
    ...asked, one: single(asked), period: periodOf(words, result), night: words.some(word => NIGHT.test(word)),
    city: cityOf(words, result), channel: channelOf(words), kind: kindOf(words), side: sideOf(words, asked), ...sumsOf(words), bare,
  };
}

/** Ничего не открыто или спросили не про файл. */
export const NOTHING = {
  accounts: [], rows: [], cases: [], groups: [], strangers: [], one: null,
  period: null, night: false, city: null, channel: null, kind: null, side: null,
  min: 0, max: Infinity, over: false, under: false, bare: false,
};

function single({ accounts, rows, cases, groups }) {
  if (rows.length === 1 && accounts.every(id => id === rows[0].from || id === rows[0].to)) return { type: 'row', id: rows[0].id };
  if (accounts.length === 1) return { type: 'account', id: accounts[0] };
  if (cases.length === 1) return { type: 'case', id: cases[0].number };
  return groups.length === 1 ? { type: 'group', id: groups[0].number } : null;
}

/** Номера, похожие на номер операции: «T999999». В файле такого перевода нет. */
function lostRows(text, result) {
  const shape = id => id.replace(/\d/g, '0').toUpperCase(), { ids, shapes } = tails(result);
  return (text.match(/(?<![\p{L}\d])[a-zа-я]{1,4}\d{3,}(?![\p{L}\d])/giu) ?? []).map(word => twins(word.toLowerCase()).toUpperCase())
    .filter(word => shapes.has(shape(word)) && !ids.has(word));
}

/** «Операция 9999», «перевод номер 5123»: одна операция с номером. «Перевод 5000 тенге» и «10 переводов» это не номер. */
function lostNumbers(words) {
  return words.flatMap((word, i) => {
    if (!/^(перевод|операци[яюи]|транзакци[яюи]|плат[её]ж)$/.test(word)) return [];
    const at = words[i + 1] === 'номер' ? i + 2 : i + 1, after = words[at + 1] ?? '';
    return /^\d+$/.test(words[at] ?? '') && !UNIT.test(after) && !MEASURE.test(after) && !isDate(words, at + 1) ? [Number(words[at])] : [];
  });
}

/** Числа рядом со словом: «дело номер 5», «пятое дело», «счёт 162». */
function numbersNear(words, noun) {
  const found = [];
  words.forEach((word, i) => {
    if (!noun.test(word)) return;
    const from = ['номер', 'под', 'n', 'т', 't'].includes(words[i + 1]) ? i + 2 : i + 1, after = numberAt(words, from),
      here = after?.value > 0 && !isDate(words, from + after.size);
    if (here && !/^(тыс|млн|миллион)/.test(words[from + after.size] ?? '')) return found.push(after.value);
    for (const back of [3, 2, 1]) { const before = numberAt(words, i - back); if (before?.size === back) return found.push(before.value); }
  });
  return found;
}
/** «Объясни ещё 162»: вместо «счёт» браузер может услышать «ещё». Одно длинное число без единиц это номер счёта. Но не 102: туда звонят. */
function lonely(words) {
  const places = words.flatMap((word, i) => (/^\d+$/.test(word) ? [i] : [])), [i] = places, before = words[i - 1] ?? '', after = words[i + 1] ?? '';
  if (places.length !== 1 || !/^\d{3,4}$/.test(words[i]) || /^(101|102|103|112)$/.test(words[i])) return null;
  return MORE.test(before) || LESS.test(before) || UNIT.test(after) || MEASURE.test(after) || monthAt(after) >= 0 ? null : Number(words[i]);
}

/** «acc 162»: номер продиктовали голосом, и буквы отделились от цифр. */
const tail = (words, result) => words.flatMap((word, i) => (/^(acc|асс|аcc|акк)$/.test(word) && /^\d+$/.test(words[i
  + 1] ?? '') ? [tails(result).accounts.get(Number(words[i + 1]))] : []));

const known = new WeakMap(); // разбор файла → короткие номера: 162 → ACC0162. Если на 162 кончаются два счёта, такой номер не понимаем
function tails(result) {
  if (!known.has(result)) {
    const index = (list, idOf) => {
      const map = new Map();
      for (const item of list) {
        const number = Number(/\d{1,9}$/.exec(idOf(item))?.[0] ?? NaN);
        map.set(number, map.has(number) ? null : item);
      }
      return map;
    };
    const ids = new Set(result.rows.map(({ id }) => twins(id.toLowerCase()).toUpperCase()));
    known.set(result, {
      ids,
      shapes: new Set([...ids].map(id => id.replace(/\d/g, '0'))),
      accounts: index([...result.accounts.keys()], id => id),
      rows: index(result.rows, row => row.id),
    });
  }
  return known.get(result);
}

/** «в Караганде» → «Караганда». Сравниваем начало слова, потому что город стоит в любом падеже. */
function cityOf(words, { rows }) {
  for (const city of new Set(rows.map(row => row.city))) {
    const stem = city.toLowerCase().replaceAll('ё', 'е').replace(/[аеиоуыюя]+$/, '');
    if (stem.length > 3 && words.some(word => word.startsWith(stem) && word.length <= stem.length + 3)) return city;
  }
  return null;
}

/** Чем платили: «картой», «через приложение», «с сайта». Просто «карта» не считается: «украли карту» это не про способ. */
function channelOf(words) {
  const after = /^(через|по|с|со|из|картой)$/, has = name => words.some((word, i) => name.test(word) && after.test(words[i - 1] ?? ''));
  if (words.includes('картой') || has(/^карт[уеы]$/)) return 'card';
  if (has(/^(приложени|телефон|мобильн)/)) return 'mobile';
  if (has(/^(сайт|интернет)/)) return 'web';
  return words.some(word => /^банкомат/.test(word)) ? 'atm' : null;
}

/** Деньги со счёта, на счёт или между двумя счетами. null: спросили про все его переводы. */
function sideOf(words, { accounts }) {
  if (!accounts.length || !words.some(word => /^(перев|плат|деньг|отправ|ушл|приш|получ|операци|транзакц)/.test(word))) return null;
  const has = name => words.some((word, i) => name.test(word) && accounts.some(id => twins(id.toLowerCase()).endsWith(twins(numberAfter(words, i)))));
  const from = has(/^(от|с|со|из)$/), to = has(/^(на|к|ко|до)$/);
  if (accounts.length > 1) return words.includes('между') || (from && to) ? 'both' : null;
  return from === to ? null : from ? 'from' : 'to';
}
/** «от счёта 162», «на ACC0162»: последние цифры номера, который стоит сразу за словом. «На счёте» это не «на счёт». */
function numberAfter(words, i) {
  const at = /^(сч[её]т[ау]?|клиент[ау]?)$/.test(words[i + 1] ?? '') ? i + 2 : i + 1;
  const word = /^(acc|асс)$/.test(words[at] ?? '') ? words[at + 1] : words[at];
  return /\d$/.test(word ?? '') ? word : 'нет';
}

/** «Ночная серия» это схема, а «ночные переводы» просто переводы ночью. */
const kindOf = words => Object.keys(KINDS).find(kind => words.some((word, i) => KINDS[kind].test(word)
  && !(kind === 'night' && NOUNS.row.test(words[i + 1] ?? '')))) ?? null;
