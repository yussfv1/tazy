// Файл с банковскими переводами: какие в нём колонки и как прочитать номер, дату и сумму.
// Саму таблицу разбирает table.js.
import { MINUTE } from './words.js';
import { readTable } from './table.js';

export const COLUMNS = [
  { key: 'transaction_id', title: 'Номер операции', example: 'T000123' },
  { key: 'timestamp', title: 'Дата и время', example: '2026-11-14 03:12:45' },
  { key: 'sender_account', title: 'Счёт отправителя', example: 'ACC0042' },
  { key: 'receiver_account', title: 'Счёт получателя', example: 'ACC0187' },
  { key: 'amount', title: 'Сумма в тенге', example: '49900' },
  { key: 'channel', title: 'Канал: mobile, atm, card, web', example: 'mobile' },
  { key: 'city', title: 'Город операции', example: 'Актобе' },
  { key: 'sender_account_age_days', title: 'Возраст счёта отправителя, дней', example: '12' },
];

const MAX_AMOUNT = 1e12; // триллион тенге: таких переводов не бывает, это сбой в файле

/** Банковские переводы. */
export const readTransactions = text => readTable(text, COLUMNS, readRow);

function readRow(value, seen) {
  const id = value('transaction_id'), from = value('sender_account'), to = value('receiver_account');
  const when = value('timestamp'), sum = value('amount');
  const time = parseTime(when), amount = parseAmount(sum);
  const age = value('sender_account_age_days');

  if (!id) return { problem: 'нет номера операции' };
  // номер попадёт в results.csv как есть, а Excel по знаку «=» запустил бы его как формулу
  if (/^(=|@|[+-]\D)/.test(id)) return { problem: `номер «${id}» похож на формулу Excel` };
  if (seen.has(id)) return { problem: `номер ${id} уже встречался выше` };
  if (!from || !to) return { problem: `${id}: не указан счёт отправителя или получателя` };
  if (time === null) return { problem: `${id}: ${aboutTime(when)}` };
  if (amount === null) return { problem: `${id}: ${aboutAmount(sum)}` };

  return {
    row: {
      id, time, from, to, amount,
      channel: value('channel').toLowerCase(),
      city: value('city'),
      age: /^\d+([.,]0+)?$/.test(age) ? Number.parseInt(age, 10) : null, // «365.0» пишет Python
    },
  };
}

const HOME = 5 * 60; // время Казахстана: UTC+5, в минутах

/**
 * «2026-11-14 03:12:45» или «14.11.2026 03:12» в миллисекунды. Время без пояса уже местное.
 * Если пояс указан («Z», «+03:00»), переводим на время Казахстана: иначе дневные переводы попали бы в ночные.
 */
export function parseTime(text) {
  const clock = '[ T]+(\\d{1,2}):(\\d{2})(?::(\\d{2})(?:\\.(\\d+))?)?(Z|[+-]\\d{2}:?\\d{2})?$';
  const iso = new RegExp(`^(\\d{4})-(\\d{1,2})-(\\d{1,2})${clock}`).exec(text);
  const local = iso ? null : new RegExp(`^(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4})${clock}`).exec(text);
  if (!iso && !local) return null;

  const [year, month, day] = iso ? [iso[1], iso[2], iso[3]] : [local[3], local[2], local[1]];
  const [hour, minute, second] = (iso ?? local).slice(4, 7).map(part => Number(part ?? 0));
  const thousandths = Math.floor(Number(`0.${(iso ?? local)[7] ?? 0}`) * 1000);
  const time = Date.UTC(year, month - 1, day, hour, minute, second, thousandths), check = new Date(time);
  const real = check.getUTCMonth() === month - 1
    && check.getUTCDate() === Number(day)
    && hour < 24
    && minute < 60
    && second < 60;
  const shift = shiftHome((iso ?? local)[8]);
  return real && shift !== null ? time + shift : null;
}

/** На сколько сдвинуть время с таким поясом, чтобы получилось местное. null: таких поясов не бывает. */
function shiftHome(zone) {
  if (!zone) return 0;
  const [, sign, hours, minutes] = /^([+-])(\d{2}):?(\d{2})$/.exec(zone) ?? ['', '+', 0, 0]; // «Z» это нулевой пояс
  if (hours > 14 || minutes > 59) return null;
  return (HOME - Number(`${sign}1`) * (hours * 60 + Number(minutes))) * MINUTE;
}

export function aboutTime(text) {
  if (!text) return 'не указана дата';
  if (/^(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\.\d{1,2}\.\d{4})$/.test(text)) return `в дате «${text}» нет времени`;
  return `непонятная дата «${text}», нужна такая: 2026-11-14 03:12:45`;
}

/** «49900», «49 900 ₸», «49.900», «49900,50» в число. Пустое, ноль и минус не принимаем. */
export function parseAmount(text) {
  if (!isSpaced(text)) return null;
  const digits = bareNumber(text);
  // Точка или запятая через каждые три цифры разделяет тысячи: тиын бывает не больше двух цифр
  for (const [group, point] of [['.', ','], [',', '.']]) {
    const [whole, rest = '', extra] = digits.split(point), groups = whole.split(group);
    const thousands = groups.length > 1
      && /^[1-9]\d{0,2}$/.test(groups[0])
      && groups.slice(1).every(part => /^\d{3}$/.test(part));
    if (thousands && extra === undefined && /^\d{0,2}$/.test(rest))
      return realAmount(`${groups.join('')}.${rest || 0}`);
  }
  const plain = digits.replace(',', '.');
  return /^\d+(\.\d+)?$/.test(plain) ? realAmount(plain) : null;
}

function realAmount(text) {
  const amount = Math.round(Number(text) * 100) / 100;
  return amount > 0 && amount <= MAX_AMOUNT ? amount : null;
}

/** Пробел внутри числа отделяет ровно три цифры: «49 900». «100 20» это, скорее всего, два числа в одной клетке. */
const isSpaced = text => !/\d[\s\u00A0\u202F'’]+\d/.test(text)
  || /(^|\D)\d{1,3}([\s\u00A0\u202F'’]\d{3})+(?!\d)/.test(text);

/** Без пробелов между тысячами и без валюты. Валюта бывает только с краю: «100₸200» это ошибка, а не 100 200. */
const bareNumber = text =>
  text.replace(/[\s\u00A0\u202F'’]/g, '').replace(/^(₸|тг\.?|тенге|kzt)|(₸|тг\.?|тенге|kzt)$/gi, '');

export function aboutAmount(text) {
  if (!text) return 'не указана сумма';
  const digits = bareNumber(text);
  if (/^\d{12,}/.test(digits.replace(/[.,](?=\d{3})/g, '')))
    return `сумма «${text}» слишком большая, похоже на ошибку в файле`;
  if (/^(-.*\d.*|0+([.,]0+\d*)?)$/.test(digits)) return `сумма «${text}»: нужна сумма больше нуля`;
  return `сумма «${text}» не похожа на число`;
}
