// Любая таблица CSV: кодировка, разделители, кавычки, проверка колонок и длины каждой строки.
// Строка с ошибкой не роняет приложение: её пропускаем и показываем человеку, что в ней не так.
import { plural } from './words.js';

const DELIMITERS = [',', ';', '\t', '|'];
const MAX_PROBLEMS = 200;

/** Байты файла в текст. Excel в Казахстане часто сохраняет CSV в кодировке Windows-1251. */
export function decodeFile(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1251').decode(buffer);
  }
}

/**
 * Разбирает текст CSV.
 * @param columns какие колонки нужны: { key, names, free, wrong }, где names это другие названия той же колонки, а free значит
 *   «можно и без неё»: тогда value(key) вернёт undefined. wrong(название из файла) скажет, почему такую колонку читать нельзя
 * @param read превращает значения одной строки в { row } или { problem }. Получает value(key), номера выше, номер строки и title(key):
 *   как эта колонка названа в файле
 * @returns {{rows: object[], problems: {line: number, text: string}[], problemCount: number, absent: string[], error: string|null}}
 * absent: каких необязательных колонок нет. error не пустой, если файл прочитать нельзя совсем.
 */
export function readTable(text, columns, read) {
  const fail = error => ({ rows: [], problems: [], problemCount: 0, absent: [], error });
  const clean = String(text ?? '').replace(/^\uFEFF/, '');

  if (!clean.trim()) return fail('Файл пустой. Нужна таблица с переводами в формате CSV.');
  if (clean.startsWith('PK') || clean.includes('\u0000')) {
    return fail('Это не CSV. Если таблица открыта в Excel, сохраните её как «CSV (разделители — запятые)».');
  }

  const lines = splitLines(clean), { top, delimiter, header, names } = readTop(lines);
  if (top < 0) return fail('В файле нет шапки с названиями колонок.');
  const find = ({ key, names = [] }) => header.findIndex(name => name === key || names.includes(name));
  const absent = columns.filter(column => find(column) < 0), missing = absent.filter(({ free }) => !free);
  if (missing.length) {
    return fail(`В файле не хватает колонок: ${missing.map(column => column.key).join(', ')}.`);
  }

  const place = Object.fromEntries(columns.map(column => [column.key, find(column)])), [{ key: first }] = columns;
  for (const { key, names = [] } of columns) {
    const alike = [...new Set(header.filter(name => name === key || names.includes(name)))];
    if (alike.length > 1)
      return fail(`Колонки ${alike.join(' и ')} означают одно и то же, и непонятно, какой верить. Оставьте одну.`);
  }
  const twice = Object.values(place).find(at => header.lastIndexOf(header[at]) !== at);
  if (twice !== undefined) return fail(`Колонка ${header[twice]} встречается дважды, и непонятно, какой верить.`);
  const strange = columns.map(({ key, wrong }) => wrong?.(place[key] < 0 ? '' : names[place[key]])).find(Boolean);
  if (strange) return fail(strange);
  const rows = [], problems = [], seen = new Set();
  let problemCount = 0;

  for (let i = top + 1; i < lines.length; i++) {
    const { cells, open } = splitLine(lines[i], delimiter);
    if (!cells.some(cell => cell.trim())) continue; // пустая строка или хвост «;;;;» из Excel
    const value = key => (place[key] < 0 ? undefined : tidy(cells[place[key]]));
    const name = value(first) ? `${value(first)}: ` : '';
    const broken = open ? `${name}кавычка открыта, но не закрыта` : wrongLength(cells, header.length, name);
    const result = broken ? { problem: broken } : read(value, seen, i + 1, key => names[place[key]] ?? '');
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
  const named = place[first] >= 0; // своих номеров нет: переводы одной минуты стоят в том же порядке, что и в файле
  rows.sort((a, b) => a.time - b.time || (named ? (a.id < b.id ? -1 : 1) : 0));
  return { rows, problems, problemCount, absent: absent.map(({ key }) => key), error: null };
}

/** Названия колонок из шапки: по ним видно, что это за файл. */
export const columnNames = text => readTop(splitLines(text.replace(/^\uFEFF/, '').slice(0, 4000))).header;

function readTop(lines) {
  const top = lines.findIndex(line => line.trim() && !/^"?sep=/i.test(line)); // «sep=;» Excel иногда пишет над шапкой
  if (top < 0) return { top, header: [], names: [] };
  const delimiter = chooseDelimiter(lines[top]), names = withoutTail(splitLine(lines[top], delimiter).cells);
  return { top, delimiter, names, header: names.map(normalizeName) };
}

const splitLines = text => text.split(/\r\n|\n|\r/);

/** Если значений меньше или больше, чем колонок, данные сдвинулись. Такую строку молча принимать нельзя. */
function wrongLength(cells, columns, name) {
  const count = cells.length < columns ? cells.length : withoutTail(cells).length;
  if (count === columns || (count < columns && cells.length >= columns)) return null;
  const guess = count < columns ? 'похоже, она обрезана' : 'похоже, внутри значения лишний разделитель';
  return `${name}в строке ${plural(count, 'значение', 'значения', 'значений')} вместо ${columns}, ${guess}`;
}

/** «Сумма, ₸» и «Сумма (тенге)» это «сумма», а «Счёт получателя» это «счет_получателя». */
const normalizeName = name =>
  tidy(name).toLowerCase().replaceAll('ё', 'е').replace(/\s*[,(].*$/, '').replace(/[\s_]+/g, '_');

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
      else if (line[i + 1] === '"') { cell += '"'; i++; }
      else {
        quoted = false;
        // после закрывающей кавычки ничего быть не должно. Если что-то есть, возвращаем кавычки: «"100"200» это
        // не 100200
        const tail = line.slice(i + 1).trimStart();
        if (tail && !tail.startsWith(delimiter)) cell = `"${cell}"`;
      }
    } else if (char === '"' && !cell.trim()) quoted = true;
    else if (char === delimiter) { cells.push(cell); cell = ''; } else cell += char;
  }
  cells.push(cell);
  // Бывает, что в кавычки взяли всю строку целиком
  if (cells.length === 1 && !quoted && cell.includes(delimiter)) return { cells: cell.split(delimiter), open: false };
  return { cells, open: quoted };
}
