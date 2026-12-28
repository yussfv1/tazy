// Файл с банковскими переводами: какие в нём колонки и как прочитать номер, дату и сумму.
// Саму таблицу разбирает table.js.
import { MINUTE, upperFirst } from './words.js';
import { readTable } from './table.js';

// names: как ещё называют эту колонку в обычных таблицах. free: файл читаем и без неё, но пёс увидит меньше
export const COLUMNS = [
  {
    key: 'transaction_id', title: 'Номер операции', example: 'T000123', free: true,
    names: ['операция', 'номер_операции', 'id_операции', 'id'],
  },
  {
    key: 'timestamp', title: 'Дата и время', example: '2026-11-14 03:12:45',
    names: ['дата_и_время', 'дата', 'дата_операции', 'дата_перевода', 'date', 'datetime', 'date_time'],
  },
  {
    key: 'sender_account', title: 'Счёт отправителя', example: 'ACC0042',
    names: ['счет_отправителя', 'отправитель', 'откуда', 'плательщик', 'sender', 'from', 'from_account'],
  },
  {
    key: 'receiver_account', title: 'Счёт получателя', example: 'ACC0187',
    names: ['счет_получателя', 'получатель', 'куда', 'receiver', 'to', 'to_account', 'beneficiary'],
  },
  {
    key: 'amount', title: 'Сумма в тенге', example: '49900',
    names: ['сумма', 'сумма_в_тенге', 'сумма_операции', 'сумма_перевода', 'amount_kzt'], wrong: name => inForeign(name),
  },
  {
    key: 'channel', title: 'Канал: mobile, atm, card, web', example: 'mobile', free: true,
    names: ['канал', 'способ', 'способ_оплаты', 'способ_перевода', 'payment_type'],
  },
  { key: 'city', title: 'Город операции', example: 'Актобе', free: true, names: ['город', 'город_операции'] },
  {
    key: 'sender_account_age_days', title: 'Возраст счёта отправителя, дней', example: '12', free: true,
    names: ['возраст_счета', 'возраст_счета_отправителя', 'дней_счету', 'account_age_days'],
  },
];
/** Время иногда стоит в своей колонке, рядом с датой. */
const CLOCK = { key: 'clock', names: ['время', 'время_операции', 'время_перевода', 'time'], free: true };

// каналы, как их пишут в обычных таблицах. Остальные слова оставляем как есть
const CHANNELS = new Map(Object.entries({
  atm: ['банкомат', 'снятие наличных', 'cash withdrawal'],
  card: ['карта', 'картой', 'оплата картой', 'credit card', 'debit card'],
  mobile: ['телефон', 'приложение', 'мобильное приложение'], web: ['сайт', 'интернет', 'интернет-банк'],
}).flatMap(([channel, words]) => words.map(word => [word, channel])));

const MAX_AMOUNT = 1e12; // триллион тенге: таких переводов не бывает, это сбой в файле

/** Валюта, если она стоит в своей колонке. Пёс считает только в тенге: 250 000 долларов не должны стать 250 000 ₸. */
export const CURRENCY = { key: 'currency', names: ['валюта', 'валюта_операции', 'код_валюты', 'currency_code'], free: true };
const TENGE = /^(kzt|398|₸|тг\.?|тнг\.?|тенге|tenge)$/i;
/** column: как названа колонка с суммой. Там уже сказано «в тенге»: тогда валюта рядом это валюта покупки или монета. */
export const aboutCurrency = (currency, column) => (currency && !TENGE.test(currency) && !/kzt|тенге|₸/i.test(column)
  ? `сумма в валюте «${currency}», а пёс считает только в тенге` : null);

/** «Сумма (USD)», «Сумма, $»: валюта стоит прямо в названии колонки. */
export function inForeign(name) {
  const [found] = /[$€₽£¥]|(?<!\p{L})(?:usdt?|eur|rub|rur|cny|gbp|kgs|uzs|btc|eth|доллар\p{L}*|евро|руб\p{L}*|юан\p{L}*|сом\p{L}*)(?!\p{L})/iu.exec(name) ?? [];
  return found ? `В колонке «${name.trim()}» суммы в другой валюте, а пёс считает только в тенге.` : null;
}

/** Банковские переводы. absent: каких колонок в файле нет, что это значит, скажет aboutGaps(). */
export function readTransactions(text) {
  const doubtful = []; // суммы вроде «500.000»: это и пятьсот тысяч, и пятьсот с тремя знаками после точки
  let thin = false;
  const table = readTable(text, [...COLUMNS, CLOCK, CURRENCY], (value, seen, line, title) => {
    const result = readRow(value, seen, line, title), sum = bareNumber(value('amount'));
    thin ||= /^(\d{4,}|0)[.,]\d{3}$/.test(sum);
    if (result.row && /^\d{1,3}[.,]\d{3}$/.test(sum)) doubtful.push({ row: result.row, sum });
    return result;
  });
  // рядом есть «1500.000» или «1 500,000», а тысячи так не пишут. Значит, во всём файле после точки стоят тиыны
  if (thin) for (const { row, sum } of doubtful) row.amount = realAmount(sum.replace(',', '.')) ?? row.amount;
  return { ...table, absent: table.absent.filter(key => key !== CLOCK.key && key !== CURRENCY.key) };
}

function readRow(value, seen, line, title) {
  // своего номера нет: берём номер строки
  const own = value('transaction_id'), id = own ?? `№${line}`, name = own ? `${own}: ` : '';
  const from = value('sender_account'), to = value('receiver_account');
  const when = moment(value('timestamp'), value(CLOCK.key)), sum = value('amount');
  const time = parseTime(when), amount = parseAmount(sum);
  const channel = (value('channel') ?? '').toLowerCase();
  const age = value('sender_account_age_days');

  if (!id) return { problem: 'нет номера операции' };
  // номер попадёт в results.csv как есть, а Excel по знаку «=» запустил бы его как формулу
  if (/^(=|@|[+-]\D)/.test(id)) return { problem: `номер «${id}» похож на формулу Excel` };
  if (seen.has(id)) return { problem: `номер ${id} уже встречался выше` };
  if (!from || !to) return { problem: `${name}не указан счёт отправителя или получателя` };
  if (time === null) return { problem: `${name}${aboutTime(when)}` };
  if (amount === null) return { problem: `${name}${aboutAmount(sum)}` };
  const strange = aboutCurrency(value(CURRENCY.key), title('amount'));
  if (strange) return { problem: `${name}${strange}` };

  return {
    row: {
      id, time, from, to, amount,
      channel: CHANNELS.get(channel) ?? channel,
      city: value('city') ?? '',
      age: /^\d+([.,]0+)?$/.test(age) ? Number.parseInt(age, 10) : null, // «365.0» пишет Python
    },
  };
}

/** «24.11.2026» и «11:52» из двух колонок. К дате без времени Excel иногда дописывает «0:00». */
function moment(date, clock) {
  const day = date.replace(/[ T]0?0:00(:00)?$/, '');
  return clock && !day.includes(':') ? `${day} ${clock}` : date;
}

const GAPS = {
  transaction_id: 'номер операции', channel: 'канал', city: 'город', sender_account_age_days: 'возраст счёта',
};

/** Чего пёс не увидит, если в файле нет каких-то колонок. Пусто, если всё на месте. */
export function aboutGaps(absent) {
  if (!absent.length) return '';
  const no = key => absent.includes(key);
  const lost = [
    no('transaction_id') && 'вместо номеров операций стоят номера строк',
    (no('city') || no('channel')) && '«Телепорт» проверить нельзя',
    no('channel') && 'не видно, где деньги сняли в банкомате и где проверяли чужие карты',
    no('sender_account_age_days') && 'новый счёт не отличить от старого',
  ].filter(Boolean).join(', ');
  const names = absent.map(key => GAPS[key]).join(', ');
  return `В файле нет колонок: ${names}. ${upperFirst(lost)}. Остальное проверено как обычно.`;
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
function isSpaced(text) {
  const [number = ''] = /\d.*\d/.exec(text) ?? [];
  return !/[\s\u00A0\u202F'’]/.test(number) || /^\d{1,3}([\s\u00A0\u202F'’]\d{3})+([.,]\d+)?$/.test(number);
}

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
