// Риск-скор от 0 до 100 и уровень.
import { ALIBI_LIMIT } from './nose.js';
import { lowerFirst } from './words.js';

export const LEVELS = [
  { id: 'high', from: 70, name: 'высокий' },
  { id: 'medium', from: 40, name: 'средний' },
  { id: 'low', from: 0, name: 'низкий' },
];

export const SUSPICIOUS = 70;

const MAX_REASONS = 3, MAX_TOGETHER = 4;
const SMALL = 15; // такой вес сам по себе ничего не значит

export const levelOf = score => LEVELS.find(level => score >= level.from);

/**
 * Складываем веса так, чтобы сумма никогда не дошла до 100:
 * каждый следующий признак закрывает часть того, что осталось до сотни.
 * Пример: 80 и 12 дают 100 − 20 × 0,88 = 82.
 */
export function combine(reasons, hasAlibi = false) {
  const score = Math.round(together(reasons));
  return hasAlibi ? Math.min(score, ALIBI_LIMIT) : score;
}

/** Общий вес без округления: иначе лесенка на экране разошлась бы с оценкой. */
const together = reasons => 100 * (1 - reasons.reduce((rest, { weight }) => rest * (1 - weight / 100), 1));

/** Самая весомая причина. */
export const mainReason = reasons => reasons.reduce((best, reason) => (reason.weight > best.weight ? reason : best));

/**
 * Не больше трёх причин, самые важные первыми. Если их больше, последние собираем в одну строку с общим весом:
 * тогда по весам на экране можно пересчитать оценку.
 */
export function topReasons(reasons) {
  const sorted = [...reasons].sort((a, b) => b.weight - a.weight);
  if (sorted.length <= MAX_REASONS) return sorted;
  const rest = sorted.slice(MAX_REASONS - 1), texts = rest.slice(0, MAX_TOGETHER).map(reason => reason.text);
  const small = rest.every(({ weight }) => weight > 0 && weight <= SMALL);
  const text = small ? `Мелкие странности: ${texts.map(lowerFirst).join('; ')}` : texts.join('. ');
  return [...sorted.slice(0, MAX_REASONS - 1), { ...rest[0], weight: together(rest), text }];
}
