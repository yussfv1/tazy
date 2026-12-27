// Переходы между экранами: что открыто, что выбрано и куда вернёт «Назад». Открытие файлов в files.js.
// Номера счетов в адресную строку не пишем: выбор лежит в памяти вкладки, поэтому «Назад» работает, а в истории
// браузера чисто.
import { analyze } from '../core/analyze.js';
import { findWallets, walletsFrom } from '../crypto/match.js';
import { byKey, fromKey, movedTo, withKey } from './moved.js';
import { app, find, TABS } from './state.js';

const FREE = ['dog', 'check', 'trick', 'rules']; // эти экраны работают и без файла
const KINDS = { cases: ['case', 'group', 'wallet'], accounts: ['account'] }; // что лежит в списках этих экранов
const MAX_PATH = 9;

let draw = () => {};
let fresh = null; // что дописали в файл, а на экранах этого ещё нет: { rows, problems, problemCount }
export const onChange = callback => { draw = callback; };
/** Нарисовать экран заново. */
export const refresh = () => draw();
/** Открыли другой файл: строки, которые ждали от прежнего, больше не нужны. */
export const dropFresh = () => { fresh = null; };
const covered = () => Boolean(document.querySelector('.report')); // экран закрыт отчётом: менять под ним ничего не надо
/** Отметку поставили из окошка пса: обновляем экран, если на нём её видно. */
export const redraw = () => { if (app.tab !== 'dog' && !covered()) draw(); };
const place = () => ({ tab: app.tab, list: app.list, focus: app.focus, selected: app.selected, inside: app.inside });
/** То же для истории браузера: «Назад» должно открыть то же дело, даже если его номер сдвинулся. */
const record = () => {
  const keep = step => ({ ...step, focus: withKey(step.focus, step.focus && app.result && find(step.focus)) });
  return { ...keep(place()), path: app.path.map(keep) };
};

/** Открыть экран и, если нужно, поменять выбор. */
export function go(tab, changes = {}) {
  Object.assign(app, { path: [], inside: false, error: null }, changes, { tab });
  applyRows();
  settle(changes.list);
  history.pushState(record(), '', `#${tab}`);
  draw();
}

/** На экранах со списком всегда что-то открыто: то, что смотрели в прошлый раз, или первая строка. */
function settle(list) {
  const kinds = KINDS[app.tab];
  if (!kinds || !app.result) return;
  if (!kinds.includes(app.focus?.type))
    Object.assign(app, { focus: app.last[app.tab] ?? first(app.tab), selected: null });
  app.last[app.tab] = app.focus;
  if (app.tab === 'cases') app.list = list ?? app.focus?.type ?? 'case'; // открыли группу, и слева тоже группы
}

function first(tab) {
  if (tab === 'cases') return app.result.cases.length ? { type: 'case', id: app.result.cases[0].number } : null;
  const [top] = [...app.result.accounts.values()].sort((a, b) => b.risk.score - a.risk.score);
  return top ? { type: 'account', id: top.id } : null;
}

/**
 * Список слева сузили, и открытого дела в нём больше нет. Справа ставим первое из найденных, а сам список не
 * трогаем: в нём ещё печатают.
 */
export function follow(type, id) {
  Object.assign(app, { focus: { type, id }, selected: null, path: [] });
  app.last[app.tab] = app.focus;
  history.replaceState(record(), '', `#${app.tab}`);
  draw('detail');
}

/** Выбрать строку в списке. */
export const choose = (type, id) => go(type === 'account' ? 'accounts' : 'cases', {
  focus: { type, id }, selected: null, inside: true,
});

/** Объяснить счёт или перевод с открытого графа. null: снова всё дело. */
export const select = target => go(app.tab, { selected: target, path: app.path, inside: true });

/** Открыть что угодно и откуда угодно. Дорогу запоминаем, поэтому сверху появится «назад». */
export function open(type, id) {
  const focus = graphTarget(type, id);
  const changes = {
    focus, selected: focus.type === type ? null : { type, id }, inside: true,
    path: [...app.path, place()].slice(-MAX_PATH)
  };
  go(focus.type === 'account' ? 'accounts' : 'cases', changes);
}

export const goBack = () => {
  const { tab, ...before } = app.path.at(-1);
  go(tab, { ...before, path: app.path.slice(0, -1) });
};

/** На чьём графе это видно: у перевода это его дело, а если дела нет, то счёт отправителя. */
export function graphTarget(type, id) {
  if (type !== 'row') return { type, id };
  const row = find({ type, id });
  return row.cases.length ? { type: 'case', id: row.cases[0].number } : { type: 'account', id: row.from };
}

export function openFromAddress(state) {
  const tab = state?.tab ?? location.hash.slice(1);
  applyRows();
  const alive = target => { // дело могло исчезнуть, если файл уже другой
    const now = target && app.result && byKey(target, app.result);
    return now && find(now) ? now : null;
  };
  Object.assign(app, {
    tab: (app.result ? TABS : FREE).includes(tab) ? tab : 'cases',
    focus: alive(state?.focus), selected: alive(state?.selected), inside: Boolean(state?.inside),
    path: (state?.path ?? []).filter(step => app.result && (!step.focus || alive(step.focus)))
      .map(step => ({ ...step, focus: alive(step.focus), selected: alive(step.selected) })),
  });
  settle(state?.list);
  draw();
}

/** Кошельки, на которые привели эти переводы: [{ wallet, links }] */
export const walletsOf = rows => walletsFrom(app.crypto?.wallets ?? [], rows);

/**
 * В файл дописали строки. Если человек сейчас работает с экраном, не дёргаем его: пересчитаем при
 * следующем нажатии.
 */
export function updateRows(rows, about) {
  fresh = { rows, ...about };
  if ((!document.hidden && app.tab !== 'dog') || covered()) return;
  applyRows();
  draw();
}

/** После пересчёта номера дел сдвигаются, поэтому выбор и отметки человека переносим на те же самые дела. */
export function applyRows() {
  if (!fresh) return;
  const { rows, ...about } = fresh, old = app.result, now = analyze(rows);
  const wallets = app.crypto?.coins ? findWallets(now, app.crypto.coins) : [];
  fresh = null;
  const move = movedTo(old, now, wallets);
  const step = item => ({ ...item, focus: move(item.focus), selected: move(item.selected) });
  const marks = [...app.marked].map(key => move(fromKey(key)));
  Object.assign(app, step(app), about, {
    result: now, crypto: app.crypto?.coins ? { ...app.crypto, wallets } : app.crypto,
    last: { cases: move(app.last.cases), accounts: move(app.last.accounts) }, path: app.path.map(step),
    marked: new Set(marks.filter(Boolean).map(({ type, id }) => `${type}:${id}`)),
  });
  settle(app.list);
}
