// Лента дежурства: переводы, которые пришли при псе, и что он о них решил. Свежие стоят сверху.
import { clock, money } from '../core/words.js';
import { open } from './app.js';
import { el, fill } from './dom.js';
import { feed, post } from './desk.js';
import { badge } from './score.js';

/** Чего ждать, пока лента пустая. */
const waiting = () => (post.showing ? 'Сейчас пойдут переводы.' : post.watching ? 'Пока ничего нового. Проверяю файл каждые 3 секунды.'
  : 'Разрешите замечать новые строки, и каждый новый перевод сразу появится здесь с оценкой.');

export function dutyFeed() {
  const list = el('ul.feed'), note = el('p.hint');
  return {
    node: el('section.duty-feed', { 'data-tour': 'feed' }, el('h2', null, 'Новые переводы'), note, list),
    refresh() {
      const rows = feed();
      note.textContent = rows.length ? '' : waiting();
      fill(list, rows.map(({ row, score, bark }) => el('li', { class: bark ? 'barked' : '' },
        el('button', { type: 'button', onclick: () => open('row', row.id) },
        el('time', null, clock(row.time)), el('span', null, `${row.from} → ${row.to}`), el('b', null, money(row.amount)), badge(score)))));
    },
  };
}
