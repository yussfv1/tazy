// Оживляет рисунки тазы: хвост виляет, бока дышат, а на бегу сменяются фазы галопа.
// Функции возвращают SVG-разметку. Чужих данных в ней нет, только наши кривые и цвета из styles/base.css.
import { GALLOP, HEAD, POSES } from './art.js';

const LAYERS = { coat: '--coat', light: '--tan', dark: '--coat-dark', collar: '--collar' };
const paint = item => Object.entries(LAYERS)
  .map(([layer, color]) => (item[layer] ? `<path d="${item[layer]}" fill="var(${color})"/>` : ''))
  .join('');

/** Размеры позы: { w, h }. Ноль под лапами посередине, поэтому нос стоит в точке w / 2. */
export const sizeOf = pose => POSES[pose];

/**
 * Пёс в одной из поз: stand стоит, sit сидит, sniff идёт по следу носом вниз, rest лежит и слушает, sleep
 * спит, bark лает.
 * tail: на сколько градусов поднять хвост, breath: от −1 до 1, вдох и выдох.
 */
export function dog(pose, { tail = 0, breath = 0 } = {}) {
  const item = POSES[pose];
  const swing = item.tail
    ? `<path d="${item.tail}" fill="var(--coat)"${tail ? ` transform="rotate(${tail.toFixed(1)} ${item.joint.join(' ')})"` : ''}/>`
    : '';
  const chest = breath ? ` transform="scale(1 ${(1 + breath * 0.012).toFixed(4)})"` : '';
  return `<g${chest}>${swing}${paint(item)}</g>`;
}

/** Пёс бежит. phase растёт на единицу с каждой фазой галопа, всего их восемь. */
export const gallop = phase => paint(GALLOP[((Math.floor(phase) % GALLOP.length) + GALLOP.length) % GALLOP.length]);

/** Голова в профиль, 95,9 на 100. */
export const head = () => paint(HEAD);
