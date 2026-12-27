// Экран «Риски»: дела, переводы и счета от самых опасных к спокойным. Слева список, справа объяснение.
import { money, number, plural } from '../core/words.js';
import { nameOf } from '../core/signs/index.js';
import { resultsCsv } from '../core/results.js';
import { levelOf } from '../core/score.js';
import { search } from '../core/search.js';
import { app, isMarked, onOpen, select } from './app.js';
import { card } from './card.js';
import { LISTS } from './lists.js';
import { badge } from './score.js';
import { choice, download, el, fill, keepFocus } from './dom.js';
import { reportButtons } from '../report/buttons.js';

const PART = 40;
const LEVELS = [
  { id: 'all', title: 'Все' },
  { id: 'high', title: 'Высокий' },
  { id: 'medium', title: 'Средний' },
  { id: 'low', title: 'Низкий' },
  { id: 'marked', title: 'Отмеченные' },
];

// Выбор человека живёт, пока открыта вкладка: ушёл на граф, вернулся, а список тот же
const START = { list: 'case', level: 'all', kind: 'all', order: 'risk', query: '', shown: PART };
const view = { ...START };
onOpen(() => Object.assign(view, START)); // в новом файле прежний фильтр только спрячет дела

const byMoney = () => view.list === 'case' && view.order === 'money';
const wide = matchMedia('(min-width: 981px)'); // на широком экране список и карточка стоят рядом, см. screens.css

export function risksScreen() {
  const root = app.path[0] ?? app.selected; // открыли перевод из карточки дела: слева остаются дела
  if (root) view.list = root.type;
  else if (view.list === 'case' && !app.result.cases.length) view.list = 'row'; // дел нет: сразу показываем переводы
  if (!app.selected?.id && wide.matches) app.selected = first();
  const { summary, cases } = app.result, left = cases.reduce((sum, item) => sum + item.now.left, 0);
  const list = el('ul.list'), more = el('div.more'), filters = el('div.filters');

  const change = next => { Object.assign(view, { shown: PART }, next); keepFocus(filters, show); };
  const show = () => {
    const current = LISTS[view.list], found = matching(current);
    fill(filters,
      current.score && choice('Уровень риска', withCounts(current), view.level, level => change({ level })),
      view.list === 'case' && [kindFilter(kind => change({ kind })), left > 0 && orderFilter(order => change({ order }))]);
    fill(list, found.slice(0, view.shown).map(item => entry(current, item)));
    fill(more, found.length === 0 && nothing(),
      found.length > view.shown && el('button', { type: 'button', onclick: () => { view.shown += PART; show(); } },
        `Показать ещё, осталось ${number(found.length - view.shown)}`));
  };

  const lists = Object.entries(LISTS).map(([id, item]) => ({ id, title: item.title, size: item.all().length }))
    .filter(({ id, size }) => size || !['group', 'wallet'].includes(id)); // групп и кошельков может не быть вовсе
  const openList = id => {
    Object.assign(view, { list: id, kind: 'all', order: 'risk', shown: PART, level: LISTS[id].score ? view.level : 'all' });
    select(id, null);
  };
  const startWithMoney = () => {
    Object.assign(view, START, { order: 'money' });
    select('case', null);
  };
  const chosen = app.selected?.id ? card(app.selected) : null;
  const heading = plural(summary.suspicious, 'подозрительный перевод', 'подозрительных перевода', 'подозрительных переводов');
  show();

  return el('section.page.risks', { class: chosen && 'has-card' },
    el('div.title-row', null,
      el('h1', null, `${heading} из ${number(summary.count)}`),
      el('div.actions', null, reportButtons(), scoresButton())),
    el('div.lead-in', null,
      !summary.suspicious && el('p', null, 'Высокого риска в этом файле нет. Самые заметные переводы стоят сверху.'),
      left > 0 && el('p', null, `Судя по файлу, ${money(left)} из этих дел ещё не ушли с последних счетов. `,
        !byMoney() && el('button.link', { type: 'button', onclick: startWithMoney }, 'Начать с них')),
      el('p', null, 'Оценка подсказывает, куда посмотреть. Она ничего не доказывает: решение принимает человек.')),
    el('div.toolbar', null,
      choice('Что показать', lists.map(({ id, title, size }) => ({ id, title, count: number(size) })), view.list, openList),
      el('input', {
        type: 'search', placeholder: 'Счёт, операция, дата или сумма', 'aria-label': 'Поиск', value: view.query,
        oninput: event => change({ query: event.target.value }),
      })),
    filters,
    el('div.split', null,
      el('div.list-side', null, list, more),
      el('div.card-side', null, chosen
        ? [el('button.back', { type: 'button', onclick: () => select(view.list, null) }, '← К списку'), chosen]
        : el('p.empty', null, 'Здесь появится объяснение.'))));
}

const scoresButton = () => el('button', {
  type: 'button', title: 'Файл results.csv: номер операции и оценка',
  onclick: () => download('results.csv', resultsCsv(app.result.rows)),
}, 'Скачать оценки');

function matching(current) {
  const fits = item => {
    if (view.list === 'case' && view.kind !== 'all' && item.kind !== view.kind) return false;
    if (view.level === 'marked') return isMarked(view.list, current.id(item));
    return view.level === 'all' || levelOf(current.score(item)).id === view.level;
  };
  if (!current.score) return search(current.all(), view.query, current.parts); // кошельки уже стоят от уверенных к сомнительным
  const byRisk = (a, b) => current.score(b) - current.score(a) || (b.amount ?? 0) - (a.amount ?? 0);
  return search(current.all().filter(fits), view.query, current.parts).sort((a, b) => (byMoney() ? b.now.left - a.now.left : 0) || byRisk(a, b));
}

/** Пока ничего не выбрали, рядом со списком стоит карточка первой строки. */
function first() {
  const current = LISTS[view.list], [item] = matching(current);
  return item ? { type: view.list, id: current.id(item) } : null;
}

/** Уровни, которых в этом списке нет, не показываем. */
function withCounts(current) {
  const count = { all: 0, high: 0, medium: 0, low: 0, marked: 0 };
  for (const item of current.all()) {
    count.all++;
    count[levelOf(current.score(item)).id]++;
    if (isMarked(view.list, current.id(item))) count.marked++;
  }
  return LEVELS.filter(({ id }) => count[id] || id === view.level || id === 'marked')
    .map(level => ({ ...level, count: number(count[level.id]) }));
}

/** Пустой список. Отметки могли остаться в других списках: подсказываем, где они. */
function nothing() {
  if (view.level !== 'marked') return el('p.hint', null, 'Ничего не нашлось.');
  const marksIn = id => [...app.marked].filter(key => key.startsWith(`${id}:`)).length;
  const others = Object.entries(LISTS).map(([id, { title }]) => ({ id, title, count: marksIn(id) }))
    .filter(({ id, count }) => count && id !== view.list);
  if (!others.length) return el('p.hint', null, 'Пока ничего не отмечено. Кнопка «Отметить для проверки» есть в каждой карточке.');
  return el('p.hint', null, 'Здесь ничего не отмечено. Отметки есть в других списках: ',
    others.map(({ id, title, count }, i) => [
      i > 0 && ', ',
      el('button.link', { type: 'button', onclick: () => { view.list = id; select(id, null); } }, `${title.toLowerCase()}, ${count}`),
    ]), '.');
}

function kindFilter(onPick) {
  const count = {};
  for (const item of app.result.cases) count[item.kind] = (count[item.kind] ?? 0) + 1;
  return dropDown('Схема', view.kind, [['all', 'любая'], ...Object.keys(count).map(kind => [kind, `${nameOf(kind)}, ${count[kind]}`])], onPick);
}

const orderFilter = onPick => dropDown('Сначала', view.order, [['risk', 'самые рискованные'], ['money', 'где деньги ещё на счёте']], onPick);

const dropDown = (title, value, options, onPick) => el('label.drop-down', null, title,
  el('select', { onchange: event => onPick(event.target.value) },
    options.map(([id, text]) => el('option', { value: id, selected: id === value }, text))));

function entry(current, item) {
  const id = current.id(item);
  const [title, right, middle, note] = byMoney() ? [item.title, money(item.now.left), item.when, item.now.text] : current.line(item);
  const open = app.path[0] ?? app.selected, active = open?.type === view.list && open.id === id;
  return el('li', null, el('button', { type: 'button', 'aria-current': active ? 'true' : null, onclick: () => select(view.list, id) },
    current.mark ? current.mark(item) : badge(current.score(item)),
    el('span.name', null, title, isMarked(view.list, id) && el('span.mark', { title: 'Отмечено для проверки' }, ' ✓')),
    el('span.right', null, right),
    middle && el('span.middle', null, middle),
    el('span.note', null, note)));
}
