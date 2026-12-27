// Помощник для тестов: собирает маленькую историю переводов.
import { analyze } from '../src/core/analyze.js';

let last = 0;

/** pay('2026-11-10 12:00', 'A', 'B', 50000) */
export function pay(when, from, to, amount, { channel = 'mobile', city = 'Актобе', age = 400 } = {}) {
  return {
    id: `X${String(++last).padStart(5, '0')}`, time: Date.parse(`${when.replace(' ', 'T')}:00Z`), from, to, amount,
    channel, city, age,
  };
}

/** Обычная жизнь счёта: несколько небольших переводов в разные дни. */
export function usualLife(id, amount = 5000, friend = `друг ${id}`) {
  return ['02', '04', '05', '07'].map((day, i) => pay(`2026-11-${day} 1${i}:20`, id, friend, amount + i * 100));
}

export function study(rows) {
  const sorted = [...rows].sort((a, b) => a.time - b.time);
  const result = analyze(sorted);
  return { ...result, score: row => row.risk.score, kinds: result.cases.map(item => item.kind) };
}
