// Таблица с сортировкой и страницами. Большой файл показываем кусками, чтобы браузер не тормозил.
import { number } from '../core/words.js';
import { el, fill, keepFocus } from './dom.js';
import { icon } from './icons.js';

/**
 * columns: [{ name, title, sort: row => значение для сортировки, show: row => что показать, right: true для чисел,
 * rare: true если на узком экране можно спрятать }]
 * name это класс столбца: по нему стили знают, куда поставить его в карточке на телефоне
 * memory: сюда таблица пишет страницу и порядок, чтобы после «назад» человек увидел то же самое место
 */
export function dataTable({ columns, rows, pageSize = 50, onRow, memory = {} }) {
  let list = rows, { page = 0, sorted = null, down = false } = memory;
  const head = el('tr'), body = el('tbody'), pager = el('div.pager');
  const wrap = el('div.table-wrap', null, el('table', null, el('thead', null, head), body));
  const turn = step => { page += step; keepFocus(pager, render); wrap.scrollIntoView({ block: 'start' }); };
  const classes = ({ name, right, rare }) => [name, right && 'right', rare && 'rare'].filter(Boolean).join(' ');

  const render = () => {
    const pages = Math.max(1, Math.ceil(list.length / pageSize));
    page = Math.min(page, pages - 1);
    Object.assign(memory, { page, sorted, down });
    const from = page * pageSize, part = list.slice(from, from + pageSize);

    fill(head, columns.map(column => el('th',
      { class: classes(column), 'aria-sort': sorted === column ? (down ? 'descending' : 'ascending') : null },
      el('button', { type: 'button', onclick: () => sortBy(column) }, column.title))));
    fill(body, part.map(row => el('tr',
      { tabindex: 0, onclick: () => onRow(row), onkeydown: event => { if (event.key === 'Enter') onRow(row); } },
      columns.map(column => el('td', { class: classes(column) }, column.show(row))))));
    fill(pager, (pages > 1 || !list.length) && [
      el('span', null,
        list.length
          ? `${number(from + 1)}–${number(from + part.length)} из ${number(list.length)}`
          : 'Ничего не нашлось'),
      pages > 1 && [
        el('button.icon',
          { type: 'button', 'aria-label': 'Предыдущая страница', disabled: page === 0, onclick: () => turn(-1) },
          icon('back')),
        el('button.icon.next',
          { type: 'button', 'aria-label': 'Следующая страница', disabled: page === pages - 1, onclick: () => turn(1) },
          icon('back')),
      ]]);
  };

  const sortBy = column => {
    down = sorted === column ? !down : Boolean(column.right || column.down);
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

  applySort();
  render();
  return {
    node: el('div', null, wrap, pager),
    show(next) { list = next; page = 0; applySort(); render(); },
  };
}
