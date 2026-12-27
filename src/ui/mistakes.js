// Общее для проверок на экране «Точность»: крупное число с подписью и список ошибок.
import { money, number } from '../core/words.js';
import { el } from './dom.js';
import { badge } from './score.js';

const SHOWN = 6;

export const fact = (value, name) => el('div', null, el('dt', null, name), el('dd', null, value));

export function mistakes(title, list, onPick = null) {
  return el('div', null, el('h3', null, title, ` ${list.length || ''}`),
    list.length === 0 ? el('p.hint', null,
      'Нет')
      : el('ul.links', null, list.slice(0, SHOWN).map(({ row, kind }) => el('li', { title: row.risk.reasons[0].text },
      badge(row.risk.score),
      el('span', null, `${money(row.amount)}, ${kind}`,
        onPick && [' ', el('button.link', { type: 'button', onclick: () => onPick(row) }, row.id)])))),
    list.length > SHOWN && el('p.hint', null, `и ещё ${number(list.length - SHOWN)}`));
}
