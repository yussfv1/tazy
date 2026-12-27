// Цепочка посредников: деньги пришли на счёт и почти сразу ушли дальше, и так несколько раз подряд.
// СВОЙ ПРИЗНАК внутри: «ромб». По дороге деньги разделили на части, а потом снова собрали на одном счёте.
import { MINUTE, after, duration, transfers } from '../words.js';
import { between, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'chain', name: 'Цепочка', own: false, weight: NOSE.chain.weight,
      about: 'Деньги пришли и в течение трёх часов почти целиком ушли дальше, на следующий счёт.',
    },
    {
      id: 'diamond', name: 'Ромб', own: true, weight: NOSE.chain.weight,
      about: 'Сумму разделили на части, провели через разные счета и снова собрали на одном.',
    },
  ],

  find(book, report, alibi) {
    const next = linkTransfers(book, report, alibi);
    const continued = new Set([...next.values()].flat().map(row => row.id));

    for (const row of book.rows) {
      if (!next.has(row.id) || continued.has(row.id)) continue; // начинаем только с начала следа
      const path = follow(row, next);
      if (path.length < NOSE.chain.minSteps) notePair(path, report);
      else noteChain(path, next, report);
    }
  },
};

/** Для каждого входящего перевода ищем, каким переводом (или какими частями) деньги ушли дальше. */
function linkTransfers(book, report, alibi) {
  const { minAmount, wait, share, part } = NOSE.chain;
  const next = new Map();
  const pieces = new Set(); // части суммы, которую уже разделили: за ними идём, даже если они небольшие
  const usable = row => row.amount >= minAmount * part && !alibi.has(row.id) && !report.isTaken(row);

  for (const income of book.rows) {
    const account = book.get(income.to);
    if (account.shop || account.hub || !usable(income) || (income.amount < minAmount && !pieces.has(income.id))) continue;
    const left = between(account.out, income.time, income.time + wait).filter(row => usable(row) && !book.get(row.to).shop);
    const whole = left.find(row => row.amount <= income.amount && row.amount >= income.amount * share);
    if (whole) { next.set(income.id, [whole]); continue; }

    const parts = left.filter(row => row.amount >= income.amount * part);
    const sum = total(parts);
    if (parts.length > 1 && sum <= income.amount && sum >= income.amount * share) {
      next.set(income.id, parts);
      parts.forEach(row => pieces.add(row.id));
    }
  }
  return next;
}

function follow(start, next) {
  const found = new Set([start]);
  for (const row of found) for (const following of next.get(row.id) ?? []) found.add(following);
  return [...found].sort((a, b) => a.time - b.time);
}

/** Всего два перевода: пришло и ушло. Подозрительно, но это ещё не цепочка. */
function notePair(path, report) {
  const wait = duration(path.at(-1).time - path[0].time);
  for (const row of path) report.note(row, 'chain', NOSE.chain.pairWeight, `Деньги пришли на счёт и через ${wait} почти целиком ушли дальше`);
}

function noteChain(path, next, report) {
  const splits = path.some(row => (next.get(row.id) ?? []).length > 1);
  const kind = splits ? 'diamond' : 'chain';
  const length = Math.max(1, Math.round((path.at(-1).time - path[0].time) / MINUTE)) * MINUTE;
  report.open(kind, path, { next: Object.fromEntries(path.map(row => [row.id, (next.get(row.id) ?? []).map(item => item.id)])) });

  path.forEach((row, i) => {
    const text = i === 0
      ? `Отсюда пошёл след: ${transfers(path.length)} друг за другом за ${duration(length)}`
      : splits
        ? 'Деньги разделили на части, провели через разные счета и снова собрали'
        : `Шаг ${i + 1} из ${path.length}: деньги пришли и ${after(row.time - path[i - 1].time)} ушли дальше`;
    report.note(row, kind, NOSE.chain.weight, text);
  });
}
