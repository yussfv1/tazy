// Из чего складываются ответы пса: карточки дел, счетов и переводов, кнопки и отбор по вопросу.
import { SUSPICIOUS } from '../core/score.js';
import { DAY, dayAndClock, money, plural } from '../core/words.js';

export const HOT = 40; // с такой оценки к счёту или переводу уже есть вопросы

export const cases = count => plural(count, 'дело', 'дела', 'дел');
export const accounts = count => plural(count, 'счёт', 'счёта', 'счетов');
export const capital = text => text.replace(/^./, letter => letter.toUpperCase());

export const risky = row => row.risk.score >= SUSPICIOUS;
export const byRisk = (a, b) => b.risk.score - a.risk.score || b.amount - a.amount;

// Карточка в ответе: куда ведёт (type и id), что написано и какая оценка.
// key не меняется, когда в файл дописали строки и номера дел сдвинулись, см. src/ui/moved.js
const CARDS = {
  case: item => ({
    id: item.number, key: item.rows[0].id, title: item.name, note: `Дело ${item.number}. ${item.now.text || item.story}`, score: item.score,
  }),
  group: group => ({ id: group.number, key: group.shared[0].id, title: group.title, note: group.when, score: group.score }),
  account: ({ id, role, risk }) => ({ id, title: `${id}, ${role}`, note: `${risk.reasons[0].text}.`, score: risk.score }),
  row: ({ id, amount, time, from, to, risk }) => ({
    id, title: `${money(amount)}, ${dayAndClock(time)}`, note: `${from} → ${to}. ${risk.reasons[0].text}.`, score: risk.score,
  }),
};
export const card = (type, item) => ({ type, ...CARDS[type](item) });
export const cards = (type, list, most = 50) => list.slice(0, most).map(item => card(type, item));

/** Кнопка под ответом. what: что сделать, все действия лежат в src/ui/chat-do.js. */
export const button = (title, what, more = {}) => ({ title, what, ...more });

/** Оставляем переводы, про которые спросили: за этот день, в этом городе, от такой суммы, этих счетов. */
export function pickRows(rows, { period, city, min, max, accounts: ids }) {
  return rows.filter(row => (!period || (row.time >= period.from && row.time <= period.to)) && (!city || row.city === city)
    && row.amount >= min && row.amount <= max && (!ids.length || ids.includes(row.from) || ids.includes(row.to)));
}

/** Тот же отбор словами: «24 ноября, город Караганда, от 500 000 ₸». Пустая строка, если условий не было. */
export function conditions({ period, city, min, max, accounts: ids }) {
  const parts = [period?.title, city && `город ${city}`, min > 0 && `от ${money(min)}`, max < Infinity && `до ${money(max)}`, ids.join(', ')];
  return parts.filter(Boolean).join(', ');
}

/** Раскладываем переводы по дням или городам. Сверху те, где их больше. */
export function groupBy(rows, keyOf) {
  const groups = new Map();
  for (const row of rows) groups.set(keyOf(row), [...(groups.get(keyOf(row)) ?? []), row]);
  return [...groups].map(([key, list]) => ({ key, rows: list })).sort((a, b) => b.rows.length - a.rows.length);
}
export const dayOf = row => Math.floor(row.time / DAY) * DAY;
