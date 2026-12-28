// Таблица для Excel: каждый перевод, его оценка и причины. Открывается двойным кликом.
import { channelName } from '../core/words.js';

const MARK = '\uFEFF';      // метка в начале: без неё Excel портит русские буквы
const BETWEEN = ';';        // русский Excel делит колонки точкой с запятой, а не запятой
const NEXT_LINE = '\r\n';

const COLUMNS = {
  'операция': row => row.id,
  'дата и время': row => dateForExcel(row.time),
  'откуда': row => row.from,
  'куда': row => row.to,
  'сумма': row => String(row.amount).replace('.', ','),
  'канал': row => (row.channel ? channelName(row.channel) : ''),
  'город': row => row.city ?? '',
  'возраст счёта': row => row.age ?? '',
  'оценка': row => row.risk.score,
  'уровень': row => row.risk.level.name,
  'причины': row => row.risk.reasons.map(reason => reason.text).join('. '),
};

/** wallets: если открыт второй файл, добавляем колонку «кошелёк», куда, похоже, ушли эти деньги. */
export function reasonsCsv(rows, wallets = []) {
  const purses = new Map(wallets.flatMap(({ id, links }) => links.map(({ row }) => [row, id])));
  const columns = purses.size ? { ...COLUMNS, 'кошелёк': row => purses.get(row) ?? '' } : COLUMNS;
  const sorted = [...rows].sort((a, b) => b.risk.score - a.risk.score || (a.id < b.id ? -1 : 1));
  const lines = [Object.keys(columns), ...sorted.map(row => Object.values(columns).map(cell => cell(row)))];
  return MARK + lines.map(cells => cells.map(safe).join(BETWEEN) + NEXT_LINE).join('');
}

/** 24.11.2026 11:52:45. Такую запись русский Excel сам узнаёт как дату, и по ней можно сортировать. */
function dateForExcel(time) {
  const [date, clock] = new Date(time).toISOString().slice(0, 19).split('T');
  return `${date.split('-').reverse().join('.')} ${clock}`;
}

/** Номера пришли из чужого файла. Начало «=» Excel принял бы за формулу, поэтому ставим перед ним апостроф. */
function safe(value) {
  const text = String(value).replace(/[\u00A0\u202F]/g, ' ').replace(/^[=+\-@\t\r]/, "'$&");
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
