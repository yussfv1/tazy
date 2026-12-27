// Оценка риска: число от 0 до 100 цветом своего уровня.
import { levelOf } from '../core/score.js';
import { el } from './dom.js';

export const badge = (score, big = false) => {
  const level = levelOf(score);
  return el(`span.score.${level.id}${big ? '.big' : ''}`,
    { title: `Риск ${score} из 100, ${level.name}` },
    String(score));
};

/** Эти слова стоят рядом с оценками, а не только в «Как считает»: по числу нельзя решить, кто виноват. */
export const HONEST = 'Оценка это подсказка, а не доказательство. Решает человек.';

export const levelName = score => `${levelOf(score).name} риск`;
