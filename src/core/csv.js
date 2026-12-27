// Чтение файла с переводами: разделители, кавычки, проверка колонок и каждой строки.
// Строка с ошибкой не роняет приложение: её пропускаем и показываем человеку, что в ней не так.
import { MINUTE, plural } from './words.js';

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

const DELIMITERS = [',', ';', '\t', '|'];
const MAX_PROBLEMS = 200;
const MAX_AMOUNT = 1e12; // триллион тенге: таких переводов не бывает, это сбой в файле

/** Байты файла в текст. Excel в Казахстане часто сохраняет CSV в кодировке Windows-1251. */
export function decodeFile(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1251').decode(buffer);
  }
}

/** Банковские переводы. */
export const readTransactions = text => readTable(text, COLUMNS, readRow);

/**
 * Разбирает текст CSV.
 * @param columns какие колонки нужны: { key, names }, где names это другие названия той же колонки
 * @param read превращает значения одной строки в { row } или { problem }
 * @returns {{rows: object[], problems: {line: number, text: string}[], problemCount: number, error: string|null}}
 * error не пустой, если файл прочитать нельзя совсем.
 */
export function readTable(text, columns, read) {
  const fail = error => ({ rows: [], problems: [], problemCount: 0, error });
  const clean = String(text ?? '').replace(/^\uFEFF/, '');

  if (!clean.trim()) return fail('Файл пустой. Нужна таблица с переводами в формате CSV.');
  if (clean.startsWith('PK') || clean.includes('\u0000')) {
    return fail('Это не CSV. Если таблица открыта в Excel, сохраните её как «CSV (разделители — запятые)».');
  }

  const lines = splitLines(clean), { top, delimiter, header } = readTop(lines);
  if (top < 0) return fail('В файле нет шапки с названиями колонок.');
  const find = ({ key, names = [] }) => header.findIndex(name => name === key || names.includes(name));
  const missing = columns.filter(column => find(column) < 0);
  if (missing.length) {
    return fail(`В файле не хватает колонок: ${missing.map(column => column.key).join(', ')}.`);
  }

  const place = Object.fromEntries(columns.map(column => [column.key, find(column)])), [{ key: first }] = columns;
  const twice = Object.values(place).find(at => header.lastIndexOf(header[at]) !== at);
  if (twice !== undefined) return fail(`Колонка ${header[twice]} встречается дважды, и непонятно, какой верить.`);
  const rows = [], problems = [], seen = new Set();
  let problemCount = 0;

  for (let i = top + 1; i < lines.length; i++) {
    const { cells, open } = splitLine(lines[i], delimiter);
    if (!cells.some(cell => cell.trim())) continue; // пустая строка или хвост «;;;;» из Excel
    const value = key => tidy(cells[place[key]]);
    const broken = open
      ? `${value(first)}: кавычка открыта, но не закрыта`
      : wrongLength(cells, header.length, value(first));
    const result = broken ? { problem: broken } : read(value, seen, i + 1);
    if (result.problem) {
      problemCount++;
      if (problems.length < MAX_PROBLEMS) problems.push({ line: i + 1, text: result.problem });
      continue;
    }
    seen.add(result.row.id);
    rows.push(result.row);
  }

  if (!rows.length) {
    const why = problemCount
      ? 'Ни одну строку не получилось прочитать.'
      : 'В файле только названия колонок, а переводов нет.';
    return { ...fail(why), problems, problemCount };
  }
  rows.sort((a, b) => a.time - b.time || (a.id < b.id ? -1 : 1));
  return { rows, problems, problemCount, error: null };
}

/** Названия колонок из шапки: по ним видно, что это за файл. */
export const columnNames = text => readTop(splitLines(text.replace(/^\uFEFF/, '').slice(0, 4000))).header;

function readTop(lines) {
  const top = lines.findIndex(line => line.trim() && !/^"?sep=/i.test(line)); // «sep=;» Excel иногда пишет над шапкой
  if (top < 0) return { top, header: [] };
  const delimiter = chooseDelimiter(lines[top]);
  return { top, delimiter, header: withoutTail(splitLine(lines[top], delimiter).cells).map(normalizeName) };
}

const splitLines = text => text.split(/\r\n|\n|\r/);

/** Если значений меньше или больше, чем колонок, данные сдвинулись. Такую строку молча принимать нельзя. */
function wrongLength(cells, columns, name) {
  const count = cells.length < columns ? cells.length : withoutTail(cells).length;
  if (count === columns || (count < columns && cells.length >= columns)) return null;
  const guess = count < columns ? 'похоже, она обрезана' : 'похоже, внутри значения лишний разделитель';
  return `${name}: в строке ${plural(count, 'значение', 'значения', 'значений')} вместо ${columns}, ${guess}`;
}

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
  const digits = bareNumber(text);
  // Точка или запятая через каждые три цифры разделяет тысячи: тиын бывает не больше двух цифр
  for (const [group, point] of [['.', ','], [',', '.']]) {
    const [whole, rest = '', extra] = digits.split(point), groups = whole.split(group);
    const thousands = groups.length > 1
      && /^[1-9]\d{0,2}$/.test(groups[0])
      && groups.slice(1).every(part => /^\d{3}$/.test(part));
    if (thousands && extra === undefined && /^\d{0,2}$/.test(rest)) return Number(`${groups.join('')}.${rest || 0}`);
  }
  const plain = digits.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(plain)) return null;
  const amount = Math.round(Number(plain) * 100) / 100;
  return amount > 0 && amount <= MAX_AMOUNT ? amount : null;
}

const bareNumber = text => text.replace(/[\s\u00A0\u202F'’]|₸|тг\.?|тенге|kzt/gi, '');

export function aboutAmount(text) {
  if (!text) return 'не указана сумма';
  const digits = bareNumber(text);
  if (/^\d{12,}/.test(digits)) return `сумма «${text}» слишком большая, похоже на ошибку в файле`;
  if (/^(-.*\d.*|0+([.,]0+\d*)?)$/.test(digits)) return `сумма «${text}»: нужна сумма больше нуля`;
  return `сумма «${text}» не похожа на число`;
}

const normalizeName = name => tidy(name).toLowerCase().replace(/\s+/g, '_');

/** Значение без пробелов по краям. Кавычку без пары убираем: это опечатка, а «ТЦ "Керуен"» не трогаем. */
function tidy(cell = '') {
  const text = cell.trim();
  return text.split('"').length % 2 ? text : text.replace(/^["\s]+|["\s]+$/g, '');
}

function withoutTail(cells) {
  let length = cells.length;
  while (length && !cells[length - 1].trim()) length--;
  return cells.slice(0, length);
}

export function chooseDelimiter(line) {
  const count = mark => line.split(mark).length;
  return DELIMITERS.reduce((best, mark) => (count(mark) > count(best) ? mark : best));
}

/**
 * Режем одну строку на значения. Внутри кавычек разделитель считается обычным знаком.
 * Кавычка работает только в начале значения, а перенос строки её закрывает: одна опечатка портит одну строку, а
 * не весь файл.
 */
export function splitLine(line, delimiter) {
  if (!line.includes('"')) return { cells: line.split(delimiter), open: false };
  const cells = [];
  let cell = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (line[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (char === '"' && !cell.trim()) quoted = true;
    else if (char === delimiter) { cells.push(cell); cell = ''; } else cell += char;
  }
  cells.push(cell);
  // Бывает, что в кавычки взяли всю строку целиком
  if (cells.length === 1 && !quoted && cell.includes(delimiter)) return { cells: cell.split(delimiter), open: false };
  return { cells, open: quoted };
}
