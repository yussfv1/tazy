// За какие дни спросили: «вчера», «24 ноября», «с 23 по 24 ноября», «за неделю», «за ноябрь».
import { DAY, day, plural } from '../core/words.js';
import { numberAt } from './numbers.js';
import { UNIT } from './sums.js';

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const WEEK = [/^воскресен/, /^понедельник/, /^вторник/, /^сред[ауы]$/, /^четверг/, /^пятниц/, /^суббот/];

export const monthAt = word => (word && word.length > 2
  ? MONTHS.findIndex((name, i) => (i === 4 ? /^ма[йяею]$/.test(word) : word.startsWith(name.slice(0, 3))))
  : -1);
const dayStart = time => Math.floor(time / DAY) * DAY;

/** Какие дни имеют в виду. Считаем от последнего дня в файле: «за неделю» это последние семь дней выписки. */
export function periodOf(words, { summary: { from, to } }) {
  const last = dayStart(to), one = (time, year) => ({ from: time, to: time + DAY - 1, title: `${day(time)}${year ? ` ${year} года` : ''}` }),
    many = count => ({ from: last - (count - 1) * DAY, to: last + DAY - 1, title: `последние ${plural(count, 'день', 'дня', 'дней')}` });
  const range = rangeOf(words, from, to);
  if (range) return range;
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

/** «С 23 по 24 ноября», «между 5 и 12 числом», «с 30 октября по 2 ноября». */
function rangeOf(words, from, to) {
  const dateAt = i => {
    const number = numberAt(words, i), month = number ? monthAt(words[i + number.size]) : -1;
    return number && number.value > 0 && number.value < 32 ? { date: number.value, month, next: i + number.size + (month >= 0 ? 1 : 0) } : null;
  };
  for (const [i, word] of words.entries()) {
    const first = /^(с|со|от|между)$/.test(word) ? dateAt(i + 1) : null;
    const second = first && (word === 'между' ? /^и$/ : /^(по|до)$/).test(words[first.next] ?? '') ? dateAt(first.next + 1) : null;
    if (!second || (second.month < 0 && /^(час|мин|тыс|млн|миллион|тенге|тг|раз|процент|перевод|дел|сч[её]т)/.test(words[second.next] ?? ''))) continue;
    const year = yearAt(words, second.next), month = second.month < 0 ? null : second.month;
    const place = (date, own) => (year ? Date.UTC(year, own, date) : inFile(date, own, from, to));
    const end = place(second.date, month), start = place(first.date, first.month < 0 ? new Date(end).getUTCMonth() : first.month);
    if (start <= end) return { from: start, to: end + DAY - 1, title: `с ${day(start)} до ${day(end)}` };
  }
  return weekRange(words, to);
}

/** «С понедельника по среду»: последние такие дни в файле. */
function weekRange(words, to) {
  const at = words.findIndex(word => /^(с|со)$/.test(word));
  const [first, second] = [at + 1, at + 3].map(i => WEEK.findIndex(name => name.test(words[i] ?? '')));
  if (at < 0 || first < 0 || second < 0 || !/^(по|до)$/.test(words[at + 2])) return null;
  const last = dayStart(to), end = last - ((new Date(last).getUTCDay() - second + 7) % 7) * DAY, start = end - ((second - first + 7) % 7) * DAY;
  return { from: start, to: end + DAY - 1, title: `с ${day(start)} до ${day(end)}` };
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

export const isDate = (words, i) => /^числ/.test(words[i] ?? '') || monthAt(words[i]) >= 0;
