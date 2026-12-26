// Таблица tazy-prichiny.csv: каждый перевод, его оценка и причины. Открывается в Excel двойным кликом.

const MARK = '\uFEFF';      // метка в начале: без неё Excel портит русские буквы
const BETWEEN = ';';        // русский Excel делит колонки точкой с запятой, а не запятой
const NEXT_LINE = '\r\n';

export function reasonsCsv(rows) {
  const lines = [...rows]
    .sort((a, b) => b.risk.score - a.risk.score || (a.id < b.id ? -1 : 1))
    .map(({ id, risk }) => [id, risk.score, risk.level.name, risk.reasons.map(reason => reason.text).join('. ')]);
  return MARK + [['операция', 'оценка', 'уровень', 'причины'], ...lines].map(cells => cells.map(safe).join(BETWEEN) + NEXT_LINE).join('');
}

/** Номер операции пришёл из чужого файла. Начало «=» Excel принял бы за формулу, поэтому ставим перед ним апостроф. */
function safe(value) {
  const text = String(value).replace(/[\u00A0\u202F]/g, ' ').replace(/^[=+\-@\t\r]/, "'$&");
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
