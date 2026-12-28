// Из чего складываются ответы пса: карточки дел, счетов и переводов, кнопки и отбор по вопросу.
import { total } from '../core/ledger.js';
import { NOSE } from '../core/nose.js';
import { SUSPICIOUS } from '../core/score.js';
import { DAY, channelName, dayAndClock, money, number, plural, transfers } from '../core/words.js';

export const HOT = 40; // с такой оценки к счёту или переводу уже есть вопросы

export const cases = count => plural(count, 'дело', 'дела', 'дел');
export const accounts = count => plural(count, 'счёт', 'счёта', 'счетов');
export const capital = text => text.replace(/^./, letter => letter.toUpperCase());

export const risky = row => row.risk.score >= SUSPICIOUS;
export const isNight = row => {
  const hour = new Date(row.time).getUTCHours();
  return hour >= NOSE.night.from || hour < NOSE.night.to;
};
export const byRisk = (a, b) => b.risk.score - a.risk.score || b.amount - a.amount;

// Карточка в ответе: куда ведёт (type и id), что написано и какая оценка.
const CARDS = {
  case: item => ({
    id: item.number, title: item.name, note: `Дело ${item.number}. ${item.now.text || item.story}`, score: item.score,
  }),
  group: group => ({ id: group.number, title: group.title, note: group.when, score: group.score }),
  account: ({ id, role, risk }) => ({
    id, title: `${id}, ${role}`, note: `${risk.reasons[0].text}.`, score: risk.score,
  }),
  row: ({ id, amount, time, from, to, risk }) => ({
    id, title: `${money(amount)}, ${dayAndClock(time)}`, note: `${from} → ${to}. ${risk.reasons[0].text}.`,
    score: risk.score,
  }),
};
export const card = (type, item) => ({ type, ...CARDS[type](item) });
export const cards = (type, list, most = 50) => list.slice(0, most).map(item => card(type, item));

/** Кнопка под ответом. what: что сделать, все действия лежат в src/ui/chat-do.js. */
export const button = (title, what, more = {}) => ({ title, what, ...more });

/**
 * Оставляем переводы, про которые спросили: за этот день, ночью, в этом городе, с карты, от такой суммы,
 * этих счетов.
 */
export function pickRows(rows, { period, night, city, channel, min, max, over, under, accounts: ids, side }) {
  const about = ({ from, to }) => (side === 'both' ? ids.includes(from) && ids.includes(to)
    : (side !== 'to' && ids.includes(from)) || (side !== 'from' && ids.includes(to)));
  return rows.filter(
    row => (!period || (row.time >= period.from && row.time <= period.to)) && (!city || row.city === city)
    && (!night || isNight(row))
      && (!channel || row.channel === channel)
      && (over ? row.amount > min : row.amount >= min)
      && (under ? row.amount < max : row.amount <= max)
      && (!ids.length || about(row)));
}

/** Тот же отбор словами: «24 ноября, город Караганда, от 500 000 ₸». Пустая строка, если условий не было. */
export function conditions({ period, night, city, channel, min, max, over, under, accounts: ids, side }) {
  const parts = [
    period?.title, night && `ночью, с ${NOSE.night.from} до ${NOSE.night.to} часов`, city && `город ${city}`,
    channel && channelName(channel),
    min > 0 && min === max ? `ровно ${money(min)}` : [
      min > 0 && `${over ? 'больше' : 'от'} ${money(min)}`, max < Infinity && `${under ? 'меньше' : 'до'} ${money(max)}`,
    ].filter(Boolean).join(' '),
    side === 'both' ? `между ${ids.join(' и ')}` : `${side ? `${WAYS[side]} ` : ''}${ids.join(', ')}`,
  ];
  return parts.filter(Boolean).join(', ');
}

const WAYS = { from: 'со счёта', to: 'на счёт' };

/** Раскладываем переводы по дням или городам. Сверху те, где их больше. */
export function groupBy(rows, keyOf) {
  const groups = new Map();
  for (const row of rows) groups.set(keyOf(row), [...(groups.get(keyOf(row)) ?? []), row]);
  return [...groups].map(([key, list]) => ({ key, rows: list })).sort((a, b) => b.rows.length - a.rows.length);
}
export const dayOf = row => Math.floor(row.time / DAY) * DAY;

const CITY = 'Город сам по себе ничего не доказывает: из-за него одного я не лаю.';
/** «24 ноября, город Караганда: 12 переводов на 3 000 000 ₸. Опасных 2.» */
export function chosen({ result: { rows }, asked }, chips) {
  const list = pickRows(rows, asked), bad = list.filter(risky).sort(byRisk), start = capital(conditions(asked));
  if (!list.length) return { say: `${start}: таких переводов в файле нет.`, chips };
  return {
    say: `${start}: ${transfers(list.length)} на ${money(total(list))}. ${bad.length ? `Опасных ${number(bad.length)}.` : 'Опасных нет.'}`,
    more: [asked.city && CITY], items: cards('row', bad.length ? bad : [...list].sort(byRisk).slice(0, 3)), chips,
  };
}
