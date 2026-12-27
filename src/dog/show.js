// Показ: переводы из файла приходят так, будто всё происходит прямо сейчас, только в 120 раз быстрее.
// Пёс видит их по одному и не знает, что будет дальше.
import { MINUTE } from '../core/words.js';

export const SPEED = 120;
const BEFORE = 12 * MINUTE, AFTER = 4 * MINUTE;
const PATIENCE = 20_000; // дольше этого пса не ждём: звук могли прервать, мс

/**
 * Берём самую длинную цепочку, которая дошла до банкомата: на ней видно, зачем спешить. Нет такой, берём
 * самое опасное дело.
 */
export function pickShow({ rows, cases }) {
  const cash = cases.filter(item => item.kind === 'chain' && item.rows.at(-1).channel === 'atm')
    .sort((a, b) => b.rows.length - a.rows.length || b.start - a.start);
  const item = cash[0] ?? cases[0];
  if (!item) return null;
  const from = item.start - BEFORE, to = item.end + AFTER;
  return {
    item,
    from,
    to,
    past: rows.filter(row => row.time < from),
    rows: rows.filter(row => row.time >= from && row.time <= to),
  };
}

/** Часы показа. Их толкает окошко пса: step(сколько миллисекунд прошло). */
export class ShowClock {
  paused = false;
  #next = 0;
  #waited = 0;

  /** onRow(перевод), когда он пришёл; onTime(время, какая часть показа прошла); onEnd в конце. */
  constructor({ from, to, rows }, { onRow, onTime, onEnd }, speed = SPEED) {
    Object.assign(this, { from, to, rows, onRow, onTime, onEnd, speed, now: from });
  }

  /** talks: пёс рассказывает о тревоге вслух. Показ ждёт, пока он договорит, иначе следующая тревога его перебьёт. */
  step(ms, talks = false) {
    if (this.paused || this.now >= this.to) return;
    this.#waited = talks ? this.#waited + ms : 0;
    if (talks && this.#waited < PATIENCE) return;
    // окно подвисло: показ не перескакивает вперёд
    this.now = Math.min(this.to, this.now + Math.min(250, ms) * this.speed);
    while (this.#next < this.rows.length && this.rows[this.#next].time <= this.now) this.onRow(this.rows[this.#next++]);
    this.onTime(this.now, (this.now - this.from) / (this.to - this.from));
    if (this.now >= this.to) this.onEnd();
  }
}
