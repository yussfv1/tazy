// Экран «Переводы»: главные числа файла и вся таблица.
import { aboutGaps } from '../core/csv.js';
import { rowParts, search } from '../core/search.js';
import { fullPeriod, money, number, plural } from '../core/words.js';
import { open } from './app.js';
import { onOpen } from './files.js';
import { app } from './state.js';
import { choice, el } from './dom.js';
import { icon } from './icons.js';
import { rowsTable } from './row-table.js';
import { saveMenu } from './save-menu.js';
import { HONEST } from './score.js';
import { problemList } from './welcome.js';

const view = { query: '', level: 'all', table: {} };
onOpen(() => Object.assign(view, { query: '', level: 'all', table: {} }));

export function rowsScreen() {
  const { rows, summary } = app.result, count = { high: 0, medium: 0, low: 0 };
  for (const { risk } of rows) count[risk.level.id]++;
  const matching = () => search(
    rows.filter(row => view.level === 'all' || row.risk.level.id === view.level),
    view.query,
    rowParts);
  const table = rowsTable(matching(), { memory: view.table, onRow: row => open('row', row.id) });
  const change = next => { Object.assign(view, next); table.show(matching()); };

  const levels = el('div'), drawLevels = () => levels.replaceChildren(choice('Риск',
    [
      ['all', 'Все', rows.length], ['high', 'Высокий', count.high], ['medium', 'Средний', count.medium],
      ['low', 'Низкий', count.low],
    ].map(([id, title, size]) => ({ id, title, count: number(size) })),
    view.level, level => { change({ level }); drawLevels(); levels.querySelector('[aria-pressed=true]').focus(); }));
  drawLevels();

  return el('section.page.wide', null,
    el('header.page-head', null, el('h1', null, 'Переводы'), saveMenu({ graph: false })),
    el('dl.facts', { 'data-tour': 'facts' },
      fact(number(summary.count), 'переводов', summary.count),
      fact(number(summary.accounts), 'счетов', summary.accounts),
      fact(money(summary.amount), 'общая сумма'),
      fact(number(summary.suspicious), 'подозрительных', null, summary.suspicious ? 'high' : ''),
      fact(fullPeriod(summary.from, summary.to), 'период')),
    el('p.hint', null, summary.suspicious ? HONEST : 'Высокого риска в этом файле нет. Самые заметные переводы стоят сверху.'),
    app.absent.length > 0 && el('p.hint', null, aboutGaps(app.absent)),
    skipped(),
    el('div.table-tools', null, levels,
      el('label.search', null, icon('search'),
        el('input', {
          type: 'search', placeholder: 'Счёт, операция, дата или сумма', 'aria-label': 'Поиск по таблице',
          value: view.query, oninput: event => change({ query: event.target.value }),
        }))),
    table.node);
}

const WORDS = { переводов: ['перевод', 'перевода', 'переводов'], счетов: ['счёт', 'счёта', 'счетов'] };
const fact = (value, name, count = null, style = '') => el('div', null,
  el('dt', null, count === null ? name : plural(count, ...WORDS[name]).split('\u00A0').at(-1)),
  el('dd', { class: style }, value));

function skipped() {
  const { problemCount, problems } = app;
  if (!problemCount) return null;
  return el('details.skipped', null,
    el('summary', null, `Не прочитал ${plural(problemCount, 'строку', 'строки', 'строк')}, остальные в порядке`),
    problemList(problems),
    problemCount > problems.length
      && el('p', null, `И ещё ${plural(problemCount - problems.length, 'строка', 'строки', 'строк')}.`));
}
