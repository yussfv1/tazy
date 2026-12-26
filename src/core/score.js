// Риск-скор от 0 до 100 и уровень.
import { ALIBI_LIMIT } from './nose.js';

export const LEVELS = [
  { id: 'high', from: 70, name: 'высокий' },
  { id: 'medium', from: 40, name: 'средний' },
  { id: 'low', from: 0, name: 'низкий' },
];

export const SUSPICIOUS = 70;

export const levelOf = score => LEVELS.find(level => score >= level.from);

/**
 * Складываем веса так, чтобы сумма никогда не дошла до 100:
 * каждый следующий признак закрывает часть того, что осталось до сотни.
 * Пример: 80 и 12 дают 100 − 20 × 0,88 = 82.
 */
export function combine(reasons, hasAlibi = false) {
  const left = reasons.reduce((rest, reason) => rest * (1 - reason.weight / 100), 1);
  const score = Math.round(100 * (1 - left));
  return hasAlibi ? Math.min(score, ALIBI_LIMIT) : score;
}

/** Самая весомая причина. */
export const mainReason = reasons => reasons.reduce((best, reason) => (reason.weight > best.weight ? reason : best));

/** Самые важные причины первыми, не больше трёх. */
export const topReasons = reasons => [...reasons].sort((a, b) => b.weight - a.weight).slice(0, 3);
