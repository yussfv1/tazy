// Экран «Опасные»: все переводы с высоким риском сразу. Сверху те деньги, которые ещё можно остановить.
import { moneyIn } from '../core/cases.js';
import { SUSPICIOUS } from '../core/score.js';
import { rowParts, search } from '../core/search.js';
import { money, number, plural, shortDay } from '../core/words.js';
import { stillThere } from '../crypto/words.js';
import { open, redraw, walletsOf } from './app.js';
import { onOpen } from './files.js';
import { openChat } from './chat.js';
import { askDog } from './chat-talk.js';
import { choice, el } from './dom.js';
import { hound } from './hound.js';
import { icon } from './icons.js';
import { isMarked, setMark } from './marks.js';
import { rowsTable } from './row-table.js';
import { HONEST, badge } from './score.js';
import { app } from './state.js';

const URGENT = 3; // столько дел, где деньги ещё на счёте, показываем карточками
const view = { query: '', show: 'all', table: {} };
onOpen(() => Object.assign(view, { query: '', show: 'all', table: {} }));

export function dangerScreen() {
  const { cases } = app.result, rows = app.result.rows.filter(row => row.risk.score >= SUSPICIOUS);
  if (!rows.length) return calm();
  const urgent = cases.map(item => ({ item, left: stillThere(item, walletsOf(item.rows)) })).filter(({ left }) => left > 0)
    .sort((a, b) => b.left - a.left);
  const stays = new Set(urgent.flatMap(({ item }) => item.rows.map(row => row.id))), left = urgent.reduce((sum, one) => sum + one.left, 0);

  const LISTS = { all: rows, left: rows.filter(row => stays.has(row.id)), marked: rows.filter(row => isMarked('row', row.id)) };
  const matching = () => search(LISTS[view.show], view.query, rowParts);
  const table = rowsTable(matching(), { memory: view.table, onRow: row => open('row', row.id) });
  const change = next => { Object.assign(view, next); table.show(matching()); };
  const picks = el('div'), draw = () => picks.replaceChildren(choice('Какие показать', [
    { id: 'all', title: 'Все', count: number(rows.length) }, { id: 'left', title: 'Деньги ещё на счёте', count: number(LISTS.left.length) },
    { id: 'marked', title: 'Отмеченные', count: number(LISTS.marked.length) },
  ], view.show, show => { change({ show }); draw(); picks.querySelector('[aria-pressed=true]').focus(); }));
  draw();

  const markAll = () => { for (const row of matching()) setMark('row', row.id, true); redraw(); };
  return el('section.page.wide.danger', null,
    el('header.page-head', null, el('h1', null, 'Опасные'), el('div.actions', null,
      el('button', { type: 'button', onclick: () => { openChat(); askDog('Покажи опасные переводы'); } }, icon('chat'), 'Спросить пса'),
      el('button', { type: 'button', onclick: markAll }, icon('tick'), 'Отметить все'))),
    el('dl.facts', null,
      fact(number(rows.length), plural(rows.length, 'перевод', 'перевода', 'переводов').split('\u00A0').at(-1), 'high'),
      fact(money(moneyIn(rows)), 'под вопросом'), left > 0 && fact(money(left), 'ещё на счетах'),
      fact(number(cases.length), plural(cases.length, 'дело', 'дела', 'дел').split('\u00A0').at(-1))),
    el('p.hint', null, `Одни и те же деньги на каждом шаге считаем один раз. ${HONEST}`),
    urgent.length > 0 && el(
      'section', null, el('h2', null, 'Сначала это: деньги ещё на счёте'), el('ul.urgent', null, urgent.slice(0, URGENT).map(urgentCard))
    ),
    el('section', null, el('h2', null, 'Все опасные переводы'),
      el('div.table-tools', null, picks,
        el('label.search', null, icon('search'), el('input', {
          type: 'search', placeholder: 'Счёт, операция, дата или сумма', 'aria-label': 'Поиск по таблице', value: view.query,
          oninput: event => change({ query: event.target.value }),
        }))),
      table.node));
}

const fact = (value, name, style = '') => el('div', null, el('dt', null, name), el('dd', { class: style }, value));

const urgentCard = ({ item, left }) => el('li', null, el('button', { type: 'button', onclick: () => open('case', item.number) },
  badge(item.score), el('b', null, money(left)), el('span', null, item.title), el('small', null, `${item.ask}.`),
  el('time', null, shortDay(item.start))));

const calm = () => el('section.page.danger', null, el('header.page-head', null, el('h1', null, 'Опасные')),
  el('div.all-calm', null, hound('rest'), el('p', null, 'Опасных переводов в этом файле нет.'),
    el('p.hint', null, 'Опасным пёс считает перевод с риском от 70.')));
