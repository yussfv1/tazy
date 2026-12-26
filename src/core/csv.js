// Чтение файла с переводами: разделители, кавычки, проверка колонок и каждой строки.
// Строка с ошибкой не роняет приложение: её пропускаем и показываем человеку, что в ней не так.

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
 * @returns {{rows: object[], problems: {line: number, text: string}[], problemCount: number, error: string|null}}
 * error не пустой, если файл прочитать нельзя совсем.
 */
export function readTransactions(text) {
  const fail = error => ({ rows: [], problems: [], problemCount: 0, error });
  const clean = String(text ?? '').replace(/^\uFEFF/, '');

  if (!clean.trim()) return fail('Файл пустой. Нужна таблица с переводами в формате CSV.');
  if (clean.startsWith('PK') || clean.includes('\u0000')) {
    return fail('Это не CSV. Если таблица открыта в Excel, сохраните её как «CSV (разделители — запятые)».');
  }

  const table = splitTable(clean);
  const header = table[0].cells.map(normalizeName);
  const missing = COLUMNS.filter(column => !header.includes(column.key));
  if (missing.length) {
    return fail(`В файле не хватает колонок: ${missing.map(column => column.key).join(', ')}.`);
  }

  const place = Object.fromEntries(COLUMNS.map(column => [column.key, header.indexOf(column.key)]));
  const rows = [];
  const problems = [];
  const seen = new Set();
  let problemCount = 0;

  for (const { cells, line } of table.slice(1)) {
    const value = key => (cells[place[key]] ?? '').trim();
    const result = readRow(value, seen);
    if (result.problem) {
      problemCount++;
      if (problems.length < MAX_PROBLEMS) problems.push({ line, text: result.problem });
      continue;
    }
    seen.add(result.row.id);
    rows.push(result.row);
  }

  if (!rows.length) return { ...fail('В файле нет ни одной строки, которую можно прочитать.'), problems, problemCount };
  rows.sort((a, b) => a.time - b.time || (a.id < b.id ? -1 : 1));
  return { rows, problems, problemCount, error: null };
}

function readRow(value, seen) {
  const id = value('transaction_id');
  const from = value('sender_account');
  const to = value('receiver_account');
  const time = parseTime(value('timestamp'));
  const amount = parseAmount(value('amount'));
  const age = Number.parseInt(value('sender_account_age_days'), 10);

  if (!id) return { problem: 'нет номера операции' };
  if (seen.has(id)) return { problem: `номер ${id} уже встречался выше` };
  if (!from || !to) return { problem: `${id}: не указан счёт отправителя или получателя` };
  if (time === null) return { problem: `${id}: непонятная дата «${value('timestamp')}»` };
  if (amount === null) return { problem: `${id}: сумма «${value('amount')}» не похожа на число` };

  return {
    row: {
      id, time, from, to, amount,
      channel: value('channel').toLowerCase(),
      city: value('city'),
      age: Number.isFinite(age) && age >= 0 ? age : null,
    },
  };
}

/** «2026-11-14 03:12:45» или «14.11.2026 03:12» в миллисекунды. Время считаем местным, пояс не двигаем. */
export function parseTime(text) {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(text);
  const local = /^(\d{1,2})\.(\d{1,2})\.(\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(text);
  if (!iso && !local) return null;

  const [year, month, day] = iso ? [iso[1], iso[2], iso[3]] : [local[3], local[2], local[1]];
  const [hour, minute, second] = (iso ?? local).slice(4, 7).map(part => Number(part ?? 0));
  const time = Date.UTC(year, month - 1, day, hour, minute, second);
  const check = new Date(time);
  const real = check.getUTCMonth() === month - 1 && check.getUTCDate() === Number(day) && hour < 24 && minute < 60;
  return real ? time : null;
}

/** «49900», «49 900 ₸», «49900,50» в число. Пустое, ноль и минус не принимаем. */
export function parseAmount(text) {
  let digits = text.replace(/[\s\u00A0\u202F₸]/g, '');
  if (/^\d+,\d{1,2}$/.test(digits)) digits = digits.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(digits)) return null;
  const amount = Number(digits);
  return amount > 0 ? amount : null;
}

const normalizeName = name => name.trim().toLowerCase().replace(/\s+/g, '_');

function splitTable(text) {
  const firstLine = text.slice(0, (text.indexOf('\n') + 1 || text.length + 1) - 1);
  const count = mark => firstLine.split(mark).length;
  const delimiter = DELIMITERS.reduce((best, mark) => (count(mark) > count(best) ? mark : best));

  // Без кавычек файл режется просто и быстро
  if (!text.includes('"')) {
    return text.split(/\r?\n|\r/)
      .map((line, i) => ({ line: i + 1, cells: line.split(delimiter), empty: !line.trim() }))
      .filter(row => !row.empty);
  }
  return splitQuoted(text, delimiter);
}

function splitQuoted(text, delimiter) {
  const table = [];
  let cells = [], cell = '', quoted = false, line = 1, start = 1;

  const endRow = () => {
    cells.push(cell);
    if (cells.some(value => value.trim())) table.push({ line: start, cells });
    cells = [];
    cell = '';
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '\n') line++;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) { cells.push(cell); cell = ''; }
    else if (char === '\n') { endRow(); start = line; }
    else if (char !== '\r') cell += char;
  }
  endRow();
  return table;
}
