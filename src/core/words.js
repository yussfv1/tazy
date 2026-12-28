// Числа, деньги и время простыми словами. Используют и «мозг», и экраны.

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const NBSP = '\u00A0';
const MONTHS = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];
const two = value => String(value).padStart(2, '0');

const split = value => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);

/** 1000 → «1000», 100166 → «100 166» */
export const number = value => (value < 10_000 ? String(Math.round(value)) : split(value));

/** 5220 → «5 220 ₸». Меньше тенге показываем с тиынами, иначе вышло бы «0 ₸». */
export const money = value => `${value > 0 && value < 0.995 ? value.toFixed(2).replace('.', ',') : split(value)}${NBSP}₸`;

/** Слово по числу: 1 перевод, 2 перевода, 5 переводов. */
export function byCount(count, one, few, many) {
  const tens = count % 100, units = count % 10;
  return units === 1 && tens !== 11 ? one : units > 1 && units < 5 && (tens < 12 || tens > 14) ? few : many;
}
/** plural(5, 'перевод', 'перевода', 'переводов') → «5 переводов» */
export const plural = (count, one, few, many) => `${number(count)}${NBSP}${byCount(count, one, few, many)}`;

/** «ждёт 1 дело», «ждут 2 дела», «ждёт 5 дел» */
export const waits = count => byCount(count, 'ждёт', 'ждут', 'ждёт');
export const transfers = count => plural(count, 'перевод', 'перевода', 'переводов');
export const people = count => plural(count, 'человек', 'человека', 'человек');
export const toPeople = count => plural(count, 'человеку', 'людям', 'людям');

/** Во сколько раз: 40.3 → «40 раз», 2.4 → «2,4 раза» */
export function times(ratio) {
  if (ratio >= 10) return plural(Math.round(ratio), 'раз', 'раза', 'раз');
  const rounded = Math.round(ratio * 10) / 10;
  return Number.isInteger(rounded)
    ? plural(rounded, 'раз', 'раза', 'раз')
    : `${String(rounded).replace('.', ',')}${NBSP}раза`;
}

/** Промежуток времени: 81 минута, 2 ч 29 мин, 3 часа, 2 дня */
export function duration(ms) {
  const minutes = Math.round(ms / MINUTE);
  if (minutes < 1) return 'меньше минуты';
  if (minutes < 120) return plural(minutes, 'минуту', 'минуты', 'минут');
  if (minutes < 600 && minutes % 60) return `${Math.floor(minutes / 60)}${NBSP}ч${NBSP}${minutes % 60}${NBSP}мин`;
  const hours = Math.round(ms / HOUR);
  if (hours < 48) return plural(hours, 'час', 'часа', 'часов');
  return plural(Math.round(ms / DAY), 'день', 'дня', 'дней');
}

/** Сколько прошло по часам, которые видит человек: с 11:52 до 12:41 это 49 минут, потому что секунд на экране нет. */
export const gap = (from, to) => (Math.floor(to / MINUTE) - Math.floor(from / MINUTE)) * MINUTE;
/** То же самое словами. Меньше минуты не бывает: «за 1 минуту». */
export const took = (from, to) => duration(Math.max(MINUTE, gap(from, to)));

/** «через 19 минут» или «меньше чем через минуту» */
export const after = ms => (ms < MINUTE / 2 ? 'меньше чем через минуту' : `через ${duration(ms)}`);

/** Какая часть денег ушла: «96%» или «всё» */
export const share = (part, whole) => (part >= whole ? 'всё' : `${Math.round(part / whole * 100)}%`);

/** Доля с десятыми: 0.013 → «1,3%» */
export const percent = share => `${(share * 100).toFixed(1).replace('.', ',')}%`;

export const clock = time => { const d = new Date(time); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
export const day = time => { const d = new Date(time); return `${d.getUTCDate()}${NBSP}${MONTHS[d.getUTCMonth()]}`; };
/** «10 ноября», а если переводы шли несколько дней, «с 10 по 12 ноября». */
export function days(first, last) {
  const from = day(first), until = day(last), [, month] = until.split(NBSP);
  return from === until ? from : `с${NBSP}${from.replace(`${NBSP}${month}`, '')} по ${until}`;
}
export const dayAndClock = time => `${day(time)}, ${clock(time)}`;
/** «24 ноя»: для узких списков */
export const shortDay = time => {
  const d = new Date(time);
  return `${d.getUTCDate()}${NBSP}${MONTHS[d.getUTCMonth()].slice(0, 3)}`;
};

/** «1–30 ноября» или «28 октября – 3 ноября» */
export function period(from, to) {
  if (day(from) === day(to)) return day(from);
  const sameMonth = MONTHS[new Date(from).getUTCMonth()] === MONTHS[new Date(to).getUTCMonth()];
  return sameMonth ? `${new Date(from).getUTCDate()}–${day(to)}` : `${day(from)} – ${day(to)}`;
}

export const year = time => new Date(time).getUTCFullYear();

/** «1–30 ноября 2026» или «28 декабря 2026 – 3 января 2027» */
export const fullPeriod = (from, to) => (year(from) === year(to)
  ? `${period(from, to)}${NBSP}${year(to)}`
  : `${day(from)}${NBSP}${year(from)} – ${day(to)}${NBSP}${year(to)}`);

/** Возраст счёта в днях: «17 дней» или «больше 4 лет» */
export function age(days) {
  const years = Math.floor(days / 365);
  if (!years) return plural(days, 'день', 'дня', 'дней');
  if (years === 1) return 'больше года';
  return `больше ${years}${NBSP}${years % 10 === 1 && years % 100 !== 11 ? 'года' : 'лет'}`;
}

const CHANNELS = { mobile: 'телефон', atm: 'банкомат', card: 'карта', web: 'сайт' };
export const channelName = channel => (Object.hasOwn(CHANNELS, channel) ? CHANNELS[channel] : channel);

/** Начало списка: «ACC0001, ACC0002 и ещё 7» */
export const few = (list, most) => list.slice(0, most).join(', ')
  + (list.length > most ? ` и ещё ${list.length - most}` : '');

export const upperFirst = text => text[0].toUpperCase() + text.slice(1);
export const lowerFirst = text => text[0].toLowerCase() + text.slice(1);

/** Дата как в исходном файле: 2026-11-24 11:52:47 */
export const stamp = time => new Date(time).toISOString().slice(0, 19).replace('T', ' ');
