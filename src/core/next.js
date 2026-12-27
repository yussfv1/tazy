// След до этого места: откуда пришли деньги и когда они, похоже, уйдут дальше. Нужно, чтобы успеть до банкомата.
import { NOSE } from './nose.js';

/** Идём от перевода назад: какие переводы принесли эти деньги. Первым в списке стоит начало следа. */
export function trailTo(row, rows) {
  const { wait, share } = NOSE.chain, trail = [row];
  for (;;) {
    const [first] = trail;
    const before = rows.findLast(
      item => item.to === first.from && item.time <= first.time && first.time - item.time <= wait
      && first.amount <= item.amount && first.amount >= item.amount * share && !trail.includes(item));
    if (!before) return trail;
    trail.unshift(before);
  }
}

/** Сколько деньги в среднем лежали на счетах этого следа. null, если перевод пока один. */
export const usualWait = trail => (trail.length > 1 ? (trail.at(-1).time - trail[0].time) / (trail.length - 1) : null);

/**
 * Когда ждать следующий шаг. Считаем по этому же следу, а если он только начался, по прошлым цепочкам из файла (spare).
 * null, если деньги ушли через банкомат или судить не по чему.
 */
export function nextStep(trail, spare = null) {
  const last = trail.at(-1), own = usualWait(trail), wait = own ?? spare;
  if (!wait || last.channel === 'atm') return null;
  return { account: last.to, amount: last.amount, wait, time: last.time + wait, own: own !== null };
}
