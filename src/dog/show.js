// Показ: переводы из файла приходят так, будто всё происходит прямо сейчас, только в 120 раз быстрее.
// Пёс видит их по одному и не знает, что будет дальше.
import { MINUTE } from '../core/words.js';

export const SPEED = 120;
const BEFORE = 12 * MINUTE, AFTER = 4 * MINUTE;

/** Берём самую длинную цепочку, которая дошла до банкомата: на ней видно, зачем спешить. Нет такой, берём самое опасное дело. */
export function pickShow({ rows, cases }) {
  const cash = cases.filter(item => item.kind === 'chain' && item.rows.at(-1).channel === 'atm')
    .sort((a, b) => b.rows.length - a.rows.length || b.start - a.start);
  const item = cash[0] ?? cases[0];
  if (!item) return null;
  const from = item.start - BEFORE, to = item.end + AFTER;
  return { item, from, to, past: rows.filter(row => row.time < from), rows: rows.filter(row => row.time >= from && row.time <= to) };
}

/** onTime(время в показе) зовём каждый кадр, onRow(перевод), когда он пришёл, onEnd в конце. */
export function playShow({ from, to, rows }, { onTime, onRow, onEnd, clock = window, speed = SPEED }) {
  let frame = 0, next = 0, last = null, now = from;
  const tick = stamp => {
    now += Math.min(250, stamp - (last ?? stamp)) * speed; // если окно подвисло, показ не перескакивает через переводы
    last = stamp;
    while (next < rows.length && rows[next].time <= now) onRow(rows[next++]);
    onTime(Math.min(now, to));
    if (now >= to) return onEnd();
    frame = clock.requestAnimationFrame(tick);
  };
  frame = clock.requestAnimationFrame(tick);
  return () => clock.cancelAnimationFrame(frame);
}
