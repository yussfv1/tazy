// Список слева: дела, группы, кошельки или счета, от самых опасных к спокойным. Поиск, порядок и отметки.
import { levelOf } from '../core/score.js';
import { nameOf } from '../core/signs/index.js';
import { findAccount, search } from '../core/search.js';
import { money, number, plural } from '../core/words.js';
import { choose, follow, go, open, walletsOf } from './app.js';
import { onOpen } from './files.js';
import { app } from './state.js';
import { coinsBox } from './coins-box.js';
import { choice, el, fill, narrow, whenShown } from './dom.js';
import { icon } from './icons.js';
import { LISTS } from './lists.js';
import { isMarked } from './marks.js';
import { purse } from './purse.js';
import { badge } from './score.js';

const PART = 60, PAUSE = 300; // сколько строк рисуем сразу и сколько ждём, пока человек допечатает, мс
const START = { query: '', order: 'risk', kind: 'all', level: 'all', shown: PART, scroll: 0 };
const views = { cases: { ...START }, accounts: { ...START } }; // выбор человека живёт, пока открыт файл
onOpen(() => { for (const view of Object.values(views)) Object.assign(view, START); });

export function listPane() {
  const type = app.tab === 'accounts' ? 'account' : app.list, current = LISTS[type], view = views[app.tab];
  const list = el('ul.list', { 'data-tour': 'list', onkeydown: walk });
  const filters = el('div.filters');
  const empty = el('div.empty');
  const exact = el('div.exact');
  const pane = el('section.list-pane', { 'aria-label': current.title });
  const scroller = el('div.scroller',
    {
      onscroll: () => {
        view.scroll = scroller.scrollTop;
        if (scroller.scrollHeight - scroller.scrollTop < scroller.clientHeight * 2) more();
      },
    },
    list,
    empty,
    type === 'wallet' && coinsBox());

  let found = [], timer = 0;
  const show = () => {
    found = matching(current, type, view);
    fill(list, found.slice(0, view.shown).map(item => entry(current, type, item, view)));
    fill(empty,
      !found.length
        && type !== 'wallet'
        && el('p.hint', null,
          view.level === 'marked'
            ? 'Здесь ничего не отмечено.'
            : view.query
            ? 'Ничего не нашлось.'
            : 'Пёс ничего подозрительного не нашёл.'));
    fill(exact, exactly(type, view.query));
    fill(filters,
      type === 'case' && [orderFilter(view, change), kindFilter(view, change)],
      type === 'account' && levelFilter(view, change));
  };
  const more = () => {
    if (view.shown < found.length) {
      list.append(...found.slice(view.shown, view.shown += PART).map(item => entry(current, type, item, view)));
    }
  };
  const change = next => {
    Object.assign(view, { shown: PART }, next);
    show();
    scroller.scrollTop = 0;
    clearTimeout(timer);
    timer = setTimeout(openFirst, 'query' in next ? PAUSE : 0, 'order' in next);
  };
  /** Чтобы справа не осталось дело, которого в списке уже нет. always: поменяли порядок, начинаем с первого. */
  const openFirst = always => {
    const [first] = found;
    if (!first || narrow() || !pane.isConnected || (!always && found.some(item => current.id(item) === app.focus?.id)))
      return;
    follow(type, current.id(first));
    show();
  };

  const place = matching(current, type, view).findIndex(item => current.id(item) === app.focus?.id);
  if (place >= view.shown) view.shown = place + 20; // открыли издалека: доводим список до этой строки
  show();
  whenShown(() => {
    scroller.scrollTop = view.scroll;
    list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  });
  return fill(pane,
    el('header', null,
      type === 'account' ? el('h1', null, 'Счета') : kinds(),
      el('label.search', null, icon('search'),
        el('input', {
          type: 'search',
          placeholder: 'Счёт, дата или сумма',
          'aria-label': 'Поиск',
          value: view.query,
          onkeydown: event => {
            if (event.key === 'Enter') (exact.firstChild ?? list.querySelector('button'))?.click();
          },
          oninput: event => change({ query: event.target.value }),
        })),
      filters, exact),
    scroller);
}

/** Набрали номер целиком: открываем сам счёт или перевод, а не ищем его среди дел. */
function exactly(type, query) {
  const account = type !== 'account' && findAccount(app.result.accounts, query);
  const row = app.result.rows.find(({ id }) => id.toLowerCase() === query.trim().toLowerCase());
  const target = account
    ? { type: 'account', id: account, risk: app.result.accounts.get(account).risk, name: 'Счёт' }
    : row && { type: 'row', id: row.id, risk: row.risk, name: 'Перевод' };
  return target
    && el('button',
      { type: 'button', onclick: () => open(target.type, target.id) },
      badge(target.risk.score),
      el('b', null, `${target.name} ${target.id}`),
      el('span', null, 'открыть'));
}

/** Переключатель над списком. Первая строка нового списка сразу открыта. */
function kinds() {
  const pick = id => {
    const [item] = LISTS[id].all();
    go('cases', { list: id, ...(item && { focus: { type: id, id: LISTS[id].id(item) }, selected: null }) });
  };
  const lists = ['case', 'group', 'wallet']
    .map(id => ({ id, title: LISTS[id].title, count: LISTS[id].all().length }))
    .filter(({ id, count }) => id !== 'group' || count);
  return choice('Что в списке',
    lists.map(({ count, ...item }) => ({ ...item, count: count ? number(count) : undefined })),
    app.list,
    pick);
}

function matching(current, type, view) {
  const items = current.all();
  if (!current.score) return search(items, view.query, current.parts); // кошельки уже стоят от уверенных к сомнительным
  const fits = item => (type !== 'case' || view.kind === 'all' || item.kind === view.kind)
    && (
      view.level === 'all'
        || (
          view.level === 'marked'
            ? isMarked(type, current.id(item))
            : type !== 'account' || levelOf(current.score(item)).id === view.level));
  const left = new Map(type === 'case' && view.order === 'money' ? items.map(item => [item, leftOf(item)]) : []);
  const ORDERS = { risk: () => 0, money: (a, b) => left.get(b) - left.get(a), fresh: (a, b) => b.start - a.start };
  const byRisk = (a, b) => current.score(b) - current.score(a);
  const order = type === 'case' ? ORDERS[view.order] : ORDERS.risk;
  return search(items.filter(fits), view.query, current.parts).sort((a, b) => order(a, b) || byRisk(a, b));
}

/** Сколько денег ещё можно застать на счёте. Если за них уже отдали криптовалюту, то спешить поздно. */
const leftOf = item => (walletsOf(item.rows).length ? 0 : item.now.left);

function entry(current, type, item, view) {
  const id = current.id(item);
  const [title, note, right] = current.line(item);
  const left = type === 'case' && view.order === 'money' && leftOf(item);
  const active = app.focus?.type === type && app.focus.id === id;
  return el('li', null, el('button',
    {
      type: 'button',
      'data-id': id,
      class: current.score ? levelOf(current.score(item)).id : 'low',
      'aria-current': active ? 'true' : null,
      onclick: () => choose(type, id),
    },
    current.score ? badge(current.score(item)) : purse(),
    el('b', null, title, isMarked(type, id) && el('span.tick', { title: 'Отмечено для проверки' }, icon('tick'))),
    el('time', null, right),
    el('small', null, left ? `${money(left)} ещё на счёте` : note)));
}

/** Стрелками вверх и вниз по списку. */
function walk(event) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key], buttons = [...event.currentTarget.querySelectorAll('button')];
  const next = step && buttons[buttons.indexOf(document.activeElement) + step];
  if (!next) return;
  event.preventDefault();
  next.focus();
  next.click();
}

const orderFilter = (view, change) => pickOne('Порядок', view.order,
  [['risk', 'Сначала опасные'], ['money', 'Деньги на счёте'], ['fresh', 'Сначала новые']],
  order => change({ order }));

function kindFilter(view, change) {
  const count = {};
  for (const { kind } of app.result.cases) count[kind] = (count[kind] ?? 0) + 1;
  return pickOne('Схема', view.kind,
    [['all', 'Все схемы'], ...Object.keys(count).map(kind => [kind, `${nameOf(kind)}, ${count[kind]}`])],
    kind => change({ kind }));
}

function levelFilter(view, change) {
  const count = { high: 0, medium: 0, low: 0 };
  for (const { risk } of app.result.accounts.values()) count[risk.level.id]++;
  return pickOne('Риск', view.level,
    [
      ['all', 'Любой риск'], ['high', `Высокий, ${number(count.high)}`],
      ['medium', `Средний, ${number(count.medium)}`], ['low', `Низкий, ${number(count.low)}`],
      ['marked', 'Отмеченные'],
    ],
    level => change({ level }));
}

export const pickOne = (label, value, options, onPick) => el('span.pick-one', null,
  el('select',
    { 'aria-label': label, onchange: event => onPick(event.target.value) },
    options.map(([id, text]) => el('option', { value: id, selected: id === value }, text))),
  icon('down'));

/** Сколько всего отмечено: строка внизу экрана. */
export function markedWords() {
  const count = type => [...app.marked].filter(key => key.startsWith(`${type}:`)).length;
  return [
    ['case', 'дело', 'дела', 'дел'], ['group', 'группа', 'группы', 'групп'],
    ['row', 'перевод', 'перевода', 'переводов'], ['account', 'счёт', 'счёта', 'счетов'],
    ['wallet', 'кошелёк', 'кошелька', 'кошельков'],
  ]
    .filter(([type]) => count(type)).map(([type, ...words]) => plural(count(type), ...words)).join(', ');
}
