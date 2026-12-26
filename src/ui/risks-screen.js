// Экран «Риски»: дела, переводы и счета от самых опасных к спокойным. Слева список, справа объяснение.
import { dayAndClock, money, number, plural } from '../core/words.js';
import { nameOf } from '../core/signs/index.js';
import { resultsCsv } from '../core/results.js';
import { levelOf } from '../core/score.js';
import { app, isMarked, onOpen, select } from './app.js';
import { card } from './card.js';
import { badge } from './score.js';
import { choice, download, el, fill } from './dom.js';
import { reportButtons } from '../report/buttons.js';

const PART = 40;
// Выбор человека живёт, пока открыта вкладка: ушёл на граф, вернулся, а список тот же
const START = { list: 'case', level: 'all', kind: 'all', query: '', shown: PART }, view = { ...START };
onOpen(() => Object.assign(view, START)); // в новом файле прежний фильтр только спрячет дела

const LISTS = {
  case: { title: 'Дела', all: () => app.result.cases, id: item => item.number, score: item => item.score, line: item => [item.title, item.when, '', item.story],
    text: item => `${item.title} ${item.accounts.join(' ')} ${item.rows.map(row => row.id).join(' ')}` },
  group: { title: 'Группы', all: () => app.result.groups, id: group => group.number, score: group => group.score, line: group => [group.title, group.when, '', group.story],
    text: group => `${group.title} ${group.cases.map(item => `${item.title} ${item.accounts.join(' ')}`).join(' ')}` },
  row: { title: 'Переводы', all: () => app.result.rows, id: row => row.id, score: row => row.risk.score, line: row => [money(row.amount), dayAndClock(row.time), `${row.from} → ${row.to}`, row.risk.reasons[0].text],
    text: row => `${row.id} ${row.from} ${row.to} ${row.city} ${row.amount}` },
  account: { title: 'Счета', all: () => [...app.result.accounts.values()], id: account => account.id, score: account => account.risk.score, line: account => [account.id, account.role, '', account.risk.reasons[0].text],
    text: account => `${account.id} ${account.role}` },
};

const LEVELS = [{ id: 'all', title: 'Все' }, { id: 'high', title: 'Высокий' }, { id: 'medium', title: 'Средний' }, { id: 'low', title: 'Низкий' }, { id: 'marked', title: 'Отмеченные' }];

export function risksScreen() {
  if (app.selected) view.list = app.selected.type;
  const { summary } = app.result;
  const list = el('ul.list'), more = el('div.more'), filters = el('div.filters');

  const change = next => { Object.assign(view, { shown: PART }, next); show(); };
  const show = () => {
    const current = LISTS[view.list];
    fill(filters,
      choice('Уровень риска', LEVELS, view.level, level => change({ level })),
      view.list === 'case' && kindFilter(kind => change({ kind })));
    const found = matching(current);
    fill(list, found.slice(0, view.shown).map(item => entry(current, item)));
    fill(more, found.length === 0 && el('p.hint', null, view.level === 'marked' ? 'Пока ничего не отмечено.' : 'Ничего не нашлось.'),
      found.length > view.shown && el('button', { type: 'button', onclick: () => { view.shown += PART; show(); } }, `Показать ещё, осталось ${number(found.length - view.shown)}`));
  };

  const lists = choice('Что показать', Object.entries(LISTS).filter(([id, item]) => id !== 'group' || item.all().length).map(([id, item]) => ({ id, title: item.title, count: number(item.all().length) })), view.list,
    id => { Object.assign(view, { list: id, kind: 'all', shown: PART }); select(id, null); });

  const chosen = app.selected?.id ? card(app.selected) : null;
  show();
  return el('section.page.risks', { class: chosen && 'has-card' },
    el('div.title-row', null,
      el('h1', null, `${plural(summary.suspicious, 'подозрительный перевод', 'подозрительных перевода', 'подозрительных переводов')} из ${number(summary.count)}`),
      el('div.actions', null, reportButtons(), el('button', { type: 'button', onclick: () => download('results.csv', resultsCsv(app.result.rows)) }, 'Скачать results.csv'))),
    el('p.ethics', null, 'Оценка подсказывает, куда посмотреть. Она ничего не доказывает: решение принимает человек.'),
    el('div.toolbar', null, lists,
      el('input', { type: 'search', placeholder: 'Найти счёт или операцию', 'aria-label': 'Поиск', value: view.query, oninput: event => change({ query: event.target.value }) })),
    filters,
    el('div.split', null,
      el('div.list-side', null, list, more),
      el('div.card-side', null, chosen
        ? [el('button.back', { type: 'button', onclick: () => select(view.list, null) }, '← К списку'), chosen]
        : el('p.empty', null, 'Выберите строку слева, и здесь появится объяснение.'))));
}

function matching(current) {
  const words = view.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return current.all()
    .filter(item => {
      if (view.level === 'marked' ? !isMarked(view.list, current.id(item)) : view.level !== 'all' && levelOf(current.score(item)).id !== view.level) return false;
      if (view.list === 'case' && view.kind !== 'all' && item.kind !== view.kind) return false;
      if (!words.length) return true;
      const text = current.text(item).toLowerCase();
      return words.every(word => text.includes(word));
    })
    .sort((a, b) => current.score(b) - current.score(a) || (b.amount ?? 0) - (a.amount ?? 0));
}

function kindFilter(onPick) {
  const count = {};
  for (const item of app.result.cases) count[item.kind] = (count[item.kind] ?? 0) + 1;
  return el('label.kind', null, 'Схема ',
    el('select', { onchange: event => onPick(event.target.value) },
      el('option', { value: 'all' }, 'любая'),
      Object.keys(count).map(kind => el('option', { value: kind, selected: view.kind === kind }, `${nameOf(kind)}, ${count[kind]}`))));
}

function entry(current, item) {
  const id = current.id(item), [title, right, middle, note] = current.line(item);
  const active = app.selected?.type === view.list && app.selected.id === id;
  return el('li', null, el('button', { type: 'button', 'aria-current': active ? 'true' : null, onclick: () => select(view.list, id) },
    badge(current.score(item)),
    el('span.name', null, title, isMarked(view.list, id) && el('span.mark', { title: 'Отмечено для проверки' }, ' ✓')),
    el('span.right', null, right),
    middle && el('span.middle', null, middle),
    el('span.note', null, note)));
}
