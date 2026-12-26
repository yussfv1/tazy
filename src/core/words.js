// Числа, деньги и время простыми словами. Используют и «мозг», и экраны.

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const NBSP = '\u00A0';
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const two = value => String(value).padStart(2, '0');

/** 476000 → «476 000» */
export const number = value => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);

/** 476000 → «476 000 ₸» */
export const money = value => `${number(value)}${NBSP}₸`;

/** plural(5, 'перевод', 'перевода', 'переводов') → «5 переводов» */
export function plural(count, one, few, many) {
  const tens = count % 100, units = count % 10;
  const word = units === 1 && tens !== 11 ? one : units > 1 && units < 5 && (tens < 12 || tens > 14) ? few : many;
  return `${number(count)}${NBSP}${word}`;
}

export const transfers = count => plural(count, 'перевод', 'перевода', 'переводов');
export const people = count => plural(count, 'человек', 'человека', 'человек');

/** Во сколько раз: 40.3 → «40 раз», 2.4 → «2,4 раза» */
export function times(ratio) {
  if (ratio >= 10) return plural(Math.round(ratio), 'раз', 'раза', 'раз');
  const rounded = Math.round(ratio * 10) / 10;
  return Number.isInteger(rounded) ? plural(rounded, 'раз', 'раза', 'раз') : `${String(rounded).replace('.', ',')}${NBSP}раза`;
}

/** Промежуток времени: 81 минута, 3 часа, 2 дня */
export function duration(ms) {
  const minutes = Math.round(ms / MINUTE);
  if (minutes < 1) return 'меньше минуты';
  if (minutes < 120) return plural(minutes, 'минуту', 'минуты', 'минут');
  const hours = Math.round(ms / HOUR);
  if (hours < 48) return plural(hours, 'час', 'часа', 'часов');
  return plural(Math.round(ms / DAY), 'день', 'дня', 'дней');
}

export const clock = time => { const d = new Date(time); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
export const day = time => { const d = new Date(time); return `${d.getUTCDate()}${NBSP}${MONTHS[d.getUTCMonth()]}`; };
export const dayAndClock = time => `${day(time)}, ${clock(time)}`;

/** Дата как в исходном файле: 2026-11-24 11:52:47 */
export const stamp = time => new Date(time).toISOString().slice(0, 19).replace('T', ' ');
