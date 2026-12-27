// Таблица с сортировкой и страницами. Большой файл показываем кусками, чтобы браузер не тормозил.
import { number } from '../core/words.js';
import { el, fill, keepFocus } from './dom.js';

/**
 * columns: [{ title, sort: row => значение для сортировки, show: row => что показать, right: true для чисел }]
 */
export function dataTable({ columns, rows, pageSize = 50, onRow }) {
  let list = rows, page = 0, sorted = null, down = false;
  const head = el('tr'), body = el('tbody'), pager = el('div.pager');
  const wrap = el('div.table-wrap', { tabindex: 0, role: 'region', 'aria-label': 'Таблица переводов' },
    el('table', null, el('thead', null, head), body));
  const turn = step => { page += step; keepFocus(pager, render); wrap.scrollIntoView({ block: 'start' }); };

  const render = () => {
    const pages = Math.max(1, Math.ceil(list.length / pageSize));
    page = Math.min(page, pages - 1);
    const from = page * pageSize, part = list.slice(from, from + pageSize);

    fill(head, columns.map(column => el('th', { class: column.right && 'right', 'aria-sort': sorted === column ? (down ? 'descending' : 'ascending') : null },
      el('button', { type: 'button', onclick: () => sortBy(column) }, column.title))));
    fill(body, part.map(row => el('tr', { onclick: () => onRow(row) },
      columns.map((column, i) => el('td', { class: column.right && 'right' },
        i === 0 ? el('button.link', { type: 'button' }, column.show(row)) : column.show(row))))));
    fill(pager,
      el('span', null, list.length ? `${number(from + 1)}–${number(from + part.length)} из ${number(list.length)}` : 'Ничего не нашлось'),
      pages > 1 && el('button', { type: 'button', disabled: page === 0, onclick: () => turn(-1) }, 'Назад'),
      pages > 1 && el('button', { type: 'button', disabled: page === pages - 1, onclick: () => turn(1) }, 'Дальше'));
  };

  const sortBy = column => {
    down = sorted === column ? !down : Boolean(column.right);
    sorted = column;
    applySort();
    page = 0;
    keepFocus(head, render);
  };
  const applySort = () => {
    if (!sorted) return;
    const compare = (a, b) => (sorted.sort(a) < sorted.sort(b) ? -1 : sorted.sort(a) > sorted.sort(b) ? 1 : 0);
    list = [...list].sort((a, b) => (down ? compare(b, a) : compare(a, b)));
  };

  render();
  return {
    node: el('div', null, wrap, pager),
    show(next) { list = next; page = 0; applySort(); render(); },
  };
}
