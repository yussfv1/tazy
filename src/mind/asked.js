// О чём спросили: находим в вопросе счета, переводы, дела, дни, города и суммы из открытого файла.
// Понимает и «ACC0162», и «счёт 162», и «пятое дело», и «больше 500 тысяч»: вслух номера произносят именно так.
import { DAY, day, plural } from '../core/words.js';
import { twins } from '../core/search.js';
import { sniff } from '../dog/sniff.js';
import { orderOf } from './numbers.js';

const HALF = { полмиллиона: 0.5, полтора: 1.5, полторы: 1.5, полутора: 1.5 };
const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const WEEK = [/^воскресен/, /^понедельник/, /^вторник/, /^сред[ауы]$/, /^четверг/, /^пятниц/, /^суббот/];
const NOUNS = {
  account: /^(сч[её]т[а-я]{0,3}|клиент[а-я]{0,2}|acc|асс)$/,
  row: /^(перевод[а-я]{0,2}|операци[а-я]{0,2}|транзакци[а-я]{0,2}|плат[её]ж[а-я]{0,2})$/,
  case: /^(дел[оауе]|делом|случа[йяюе]|случаем)$/, group: /^групп[ауые]$/ };
const UNIT = /^(миллион|млн|лям|тыс|к$)/, MEASURE = /^(тенге|тг|руб|доллар|евро|процент|раз|минут|час|дн[яей]|день|год|лет|человек|перевод|операци)/;
const KINDS = {
  chain: /^цепоч/, ring: /^(кольц|колец)/, diamond: /^ромб/, collector: /^сборщик/, split: /^(дробл|смурф)/, fan: /^веер/, night: /^ночн\p{L}+$/u,
  teleport: /^телепорт/, bait: /^нажив/, pyramid: /^пирамид/, copy: /^копирк/, double: /^дубл/, swap: /^подмен/, exchange: /^обменник/,
  pack: /^ста[яеию]$/, path: /^троп/, amount: /^скач(ок|к)/,
};
const NIGHT = /^ноч(ь|ью|и|ам|н\p{L}+)$/u;
const MORE = /^(больше|свыше|выше|дороже|крупнее|более|от|минимум)$/, LESS = /^(меньше|дешевле|менее|ниже|до)$/;

/** Слова и числа вопроса по отдельности: «ACC0162» → «acc», «0162» */
const split = text => text.toLowerCase().replaceAll('ё', 'е').replace(/(\d)[ \u00A0](?=\d{3}(?!\d))/g, '$1').match(/\d+(?:[.,]\d+)?|\p{L}+/gu) ?? [];

/**
 * @returns {{ accounts: string[], rows: object[], cases: object[], groups: object[], strangers: string[], one: { type, id }|null,
 *   period: { from, to, title }|null, night: boolean, city: string|null, channel: string|null, kind: string|null, min: number, max: number, bare: boolean }}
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
  accounts: [], rows: [], cases: [], groups: [], strangers: [], one: null, period: null, night: false, city: null, channel: null, kind: null, side: null, min: 0, max: Infinity, bare: false,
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

/** «5», «21 е», «пятого» → число. size: сколько слов оно заняло. */
function numberAt(words, i) {
  const word = words[i] ?? '';
  if (/^\d+$/.test(word)) return { value: Number(word), size: ['го', 'е', 'ое', 'му', 'й', 'я'].includes(words[i + 1]) ? 2 : 1 };
  if (/^последн/.test(word)) return { value: -1, size: 1 };
  const order = orderOf(word);
  return order ? { value: order, size: 1 } : null;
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
const isDate = (words, i) => /^числ/.test(words[i] ?? '') || monthAt(words[i]) >= 0;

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
    known.set(result, { ids, shapes: new Set([...ids].map(id => id.replace(/\d/g, '0'))), accounts: index([...result.accounts.keys()], id => id), rows: index(result.rows, row => row.id) });
  }
  return known.get(result);
}

const monthAt = word => (word && word.length > 2
  ? MONTHS.findIndex((name, i) => (i === 4 ? /^ма[йяею]$/.test(word) : word.startsWith(name.slice(0, 3))))
  : -1);
const dayStart = time => Math.floor(time / DAY) * DAY;

/** Какие дни имеют в виду. Считаем от последнего дня в файле: «за неделю» это последние семь дней выписки. */
function periodOf(words, { summary: { from, to } }) {
  const last = dayStart(to), one = (time, year) => ({ from: time, to: time + DAY - 1, title: `${day(time)}${year ? ` ${year} года` : ''}` }),
    many = count => ({ from: last - (count - 1) * DAY, to: last + DAY - 1, title: `последние ${plural(count, 'день', 'дня', 'дней')}` });
  for (let i = 0; i < words.length; i++) {
    const [, d, m] = (UNIT.test(words[i + 1] ?? '') ? null : /^(\d{1,2})\.(\d{1,2})$/.exec(words[i])) ?? [], number = d ? null : numberAt(words, i),
      next = number && words[i + number.size];
    const month = d ? Number(m) - 1 : monthAt(next), date = d ? Number(d) : number?.value;
    const year = yearAt(words, d ? i + 1 : i + (number?.size ?? 0) + 1);
    if (date > 0 && date < 32 && month >= 0 && month < 12) return one(year ? Date.UTC(year, month, date) : inFile(date, month, from, to), year);
    if (date > 0 && date < 32 && /^числ/.test(next ?? '')) return one(inFile(date, null, from, to));
  }
  const count = words.findIndex((word, i) => /^(дн[яей]{1,2}|день|суток)$/.test(word) && /^последн/.test(words[i - 2] ?? words[i - 1] ?? ''));
  if (count > 0) return many(Number(words[count - 1]) || 1);
  const ago = words.includes('вчера') ? 1 : words.includes('позавчера') ? 2 : 0;
  if (ago) return one(last - ago * DAY);
  if (words.some(word => /^недел/.test(word))) return many(7);
  const at = words.findIndex(word => monthAt(word) >= 0);
  if (at >= 0) return wholeMonth(monthAt(words[at]), yearAt(words, at + 1), from, to);
  if (words.some(word => /^месяц/.test(word))) return many(30);
  const week = WEEK.findIndex(name => words.some(word => name.test(word)));
  if (week >= 0) return one(last - ((new Date(last).getUTCDay() - week + 7) % 7) * DAY);
  return null;
}

/** Год после месяца: «24 ноября 2025 года». Не назвали: null. */
const yearAt = (words, i) => (/^20\d\d$/.test(words[i] ?? '') ? Number(words[i]) : null);

/** «За ноябрь»: весь месяц. Год не назвали: берём тот, который есть в файле. */
function wholeMonth(month, said, from, to) {
  const year = said ?? new Date(inFile(1, month, from, to)).getUTCFullYear();
  return { from: Date.UTC(year, month, 1), to: Date.UTC(year, month + 1, 1) - 1, title: `${MONTHS[month]}${said ? ` ${said} года` : ''}` };
}

/** Число и месяц ставим в тот год, который есть в файле. Месяц не назвали: берём последний подходящий. */
function inFile(date, month, from, to) {
  for (let time = dayStart(to); time >= dayStart(from); time -= DAY) { const d = new Date(time); if (d.getUTCDate() === date && (month === null
    || d.getUTCMonth() === month)) return time; }
  const end = new Date(to);
  return Date.UTC(end.getUTCFullYear(), month ?? end.getUTCMonth(), date);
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
  const at = /^(сч[её]т[ау]?|клиент[ау]?)$/.test(words[i + 1] ?? '') ? i + 2 : i + 1, word = /^(acc|асс)$/.test(words[at] ?? '') ? words[at + 1] : words[at];
  return /\d$/.test(word ?? '') ? word : 'нет';
}

/** «Ночная серия» это схема, а «ночные переводы» просто переводы ночью. */
const kindOf = words => Object.keys(KINDS).find(kind => words.some((word, i) => KINDS[kind].test(word)
  && !(kind === 'night' && NOUNS.row.test(words[i + 1] ?? '')))) ?? null;

const scaleOf = unit => (/^(миллион|млн|лям)/.test(unit) ? 1e6 : /^(тыс|к$)/.test(unit) ? 1000 : 1);

/** «больше 500 тысяч» → min: 500000. «меньше миллиона» → max. */
function sumsOf(words) {
  const from = words.indexOf('между'), [low, and, high, unit = ''] = words.slice(from + 1); // «между 100 и 200 тысяч»
  if (from >= 0 && and === 'и' && Number(low) && Number(high)) {
    const times = scaleOf(unit), max = Number(high) * times;
    if (max >= 1000) return { min: Number(low) * (low * 1 < 1000 ? times : 1), max };
  }
  const at = (word, i) => {
    if (!MORE.test(word) && !LESS.test(word)) return null;
    const own = /^(миллион|млн|лям)/.test(words[i + 1] ?? ''),
      start = own ? 1 : Number((words[i + 1] ?? '').replace(',', '.')) || HALF[words[i + 1]];
    const unit = own ? words[i + 1] : words[i + 1] === 'полмиллиона' ? 'млн' : words[words[i + 2] === 'до' ? i + 4 : i + 2] ?? '';
    const sum = start * scaleOf(unit);
    return sum >= 1000 ? { [MORE.test(word) ? 'min' : 'max']: sum } : null;
  };
  return Object.assign({ min: 0, max: Infinity }, ...words.map(at).filter(Boolean));
}
