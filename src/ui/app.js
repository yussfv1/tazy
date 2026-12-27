// Переходы между экранами и открытие файлов.
// Номера счетов в адресную строку не пишем: выбор лежит в памяти вкладки, поэтому «Назад» работает, а в истории
// браузера чисто.
import { analyze } from '../core/analyze.js';
import { COLUMNS, decodeFile, readTransactions } from '../core/csv.js';
import { printOf } from '../core/ledger.js';
import { forgetTexts } from '../core/search.js';
import { findWallets, walletsFrom } from '../crypto/match.js';
import { COIN_COLUMNS, looksLikeCoins, readCoins } from '../crypto/read.js';
import { byKey, fromKey, movedTo, withKey } from './moved.js';
import { ownFile } from './own-file.js';
import { app, EMPTY, find, TABS } from './state.js';

const FREE = ['dog', 'check', 'rules']; // эти экраны работают и без файла
const KINDS = { cases: ['case', 'group', 'wallet'], accounts: ['account'] }; // что лежит в списках этих экранов
const MAX_PATH = 9;

let draw = () => {};
const openers = [], opened = () => { for (const callback of openers) callback(); };
let fresh = null; // строки, которые дописали в файл, а на экранах их ещё нет
export const onChange = callback => { draw = callback; };
const covered = () => Boolean(document.querySelector('.report')); // экран закрыт отчётом: менять под ним ничего не надо
/** Отметку поставили из окошка пса: обновляем экран, если на нём её видно. */
export const redraw = () => { if (app.tab !== 'dog' && !covered()) draw(); };
/** Закрыли сообщение об ошибке. */
export const closeError = () => { app.error = null; draw(); };
/** Открыли другой файл или всё забыли. */
export const onOpen = callback => { openers.push(callback); };

let permit = async () => true;
/** callback решает, можно ли стереть отметки, которые ещё не попали в отчёт. */
export const onLosingMarks = callback => { permit = callback; };
/** Отметки живут, пока открыт этот файл. Перед другим файлом спрашиваем, а с примером терять нечего. */
export const mayReplace = async () => !app.marked.size || app.saved || app.example || permit();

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

/** tab: на каком экране остаться после открытия. */
export async function openFile(file, handle = null, tab = 'cases') {
  const bytes = await file?.arrayBuffer().catch(() => null);
  return bytes ? openText(decodeFile(bytes), file.name, { handle, tab }) : showError(UNREADABLE, (file ?? handle).name);
}
export const openHandle = async (handle, tab) => openFile(await handle.getFile().catch(() => null), handle, tab);
const UNREADABLE = 'Он не читается. Возможно, это папка или файл сейчас занят другой программой.';

/** Человек дал доступ к файлу на диске. Если это тот же самый файл, отметки остаются на месте. */
export async function connect(handle, tab) {
  const bytes = await handle.getFile().then(file => file.arrayBuffer()).catch(() => null);
  const { rows } = bytes ? readTransactions(decodeFile(bytes)) : {}, prints = new Set(rows?.map(printOf));
  if (!app.result.rows.every(row => prints.has(printOf(row)))) return openHandle(handle, tab);
  Object.assign(app, { handle, file: handle.name });
}

export async function openExample(changes) {
  const text = await ownFile('data/transactions.csv').catch(() => null);
  return text === null
    ? showError('Не нашёл файл с примером: data/transactions.csv')
    : openText(text, 'transactions.csv', { example: true, ...changes });
}

export async function openText(text, name, { handle = null, tab = 'cases', example = false, ...changes } = {}) {
  if (looksLikeCoins(text)) {
    return app.result
      ? calmly(name, () => openCoins(text, name))
      : showError('Это файл с кошельками. Сначала откройте банковские переводы, а его добавьте вторым.', name);
  }
  if (!example && !(await mayReplace())) return;
  await calmly(name, () => {
    const { rows, problems, problemCount, error } = readTransactions(text);
    if (error) return showError(error, name, problems);
    openRows(rows, name, { problems, problemCount, handle, tab, example, ...changes });
  });
}

/** Сначала даём экрану показать «Читаю файл», потом считаем. Ошибка внутри приложения прежние данные не портит. */
async function calmly(name, work) {
  app.busy = true;
  draw();
  await new Promise(done => setTimeout(done, 30));
  try { work(); } catch (problem) {
    console.error(problem);
    showError('Внутри приложения что-то сломалось на этом файле. Прежние данные на месте.', name);
  }
}

/** Второй файл: переводы на кошельки. Оценки он не меняет, только показывает, куда деньги ушли из банка. */
function openCoins(text, name, example = false) {
  const { rows: coins, error, problemCount, problems } = readCoins(text);
  app.busy = false;
  if (error && app.crypto?.coins)
    return showError(`${error} Прежний файл с кошельками на месте.`, name, problems, COIN_COLUMNS);
  forgetMarks('wallet:');
  forgetTexts();
  app.crypto = error
    ? { file: name, error, problems: problems.slice(0, 3) }
    : { file: name, coins, wallets: findWallets(app.result, coins), problemCount, example };
  const [best] = app.crypto.wallets ?? [];
  go('cases', {
    list: 'wallet',
    ...(best ? { focus: { type: 'wallet', id: best.id }, selected: null } : { focus: app.last.cases ?? null }),
  });
}

/** Файл точно с кошельками: если колонок не хватает, так и скажем. */
export const openCoinsText = (text, name, example) => calmly(name, () => openCoins(text, name, example));
export const openCoinsExample = async () => openCoinsText(
  await ownFile('data/crypto.csv').catch(() => ''),
  'crypto.csv',
  true);
const forgetMarks = start => { for (const key of [...app.marked]) if (key.startsWith(start)) app.marked.delete(key); };

/** Убрать второй файл. Если смотрели на кошелёк, показывать больше нечего. */
export function forgetCoins() {
  app.crypto = null;
  forgetMarks('wallet:');
  forgetTexts();
  if (app.last.cases?.type === 'wallet') delete app.last.cases;
  go('cases', { list: 'case', selected: null, focus: app.focus?.type === 'wallet' ? null : app.focus });
}

/** Кошельки, на которые привели эти переводы: [{ wallet, links }] */
export const walletsOf = rows => walletsFrom(app.crypto?.wallets ?? [], rows);

export function openRows(rows, name, { tab = 'cases', focus = null, ...rest } = {}) {
  fresh = null;
  Object.assign(app, EMPTY, rest, { file: name, result: analyze(rows), marked: new Set(), last: {} });
  opened();
  // дел нет: показываем сразу все переводы
  go(tab === 'cases' && !app.result.cases.length ? 'rows' : tab, { focus, selected: null });
}

/** На время обучения откладываем файл человека вместе с отметками, а потом возвращаем. */
export const putAside = () => ({ ...app });
export function bringBack(own) {
  fresh = null;
  Object.assign(app, own);
  opened();
  go(own.tab, { focus: own.focus, selected: own.selected, inside: own.inside, list: own.list });
}

/** «Пёс, забудь всё»: как будто файл не открывали. */
export function forgetFile() {
  fresh = null;
  Object.assign(app, EMPTY, { marked: new Set(), last: {} });
  opened();
  go('cases');
}

/**
 * В файл дописали строки. Если человек сейчас работает с экраном, не дёргаем его: пересчитаем при
 * следующем нажатии.
 */
export function updateRows(rows) {
  fresh = rows;
  if ((!document.hidden && app.tab !== 'dog') || covered()) return;
  applyRows();
  draw();
}

/** После пересчёта номера дел сдвигаются, поэтому выбор и отметки человека переносим на те же самые дела. */
export function applyRows() {
  if (!fresh) return;
  const old = app.result, now = analyze(fresh), wallets = app.crypto?.coins ? findWallets(now, app.crypto.coins) : [];
  fresh = null;
  const move = movedTo(old, now, wallets);
  const step = item => ({ ...item, focus: move(item.focus), selected: move(item.selected) });
  const marks = [...app.marked].map(key => move(fromKey(key)));
  Object.assign(app, step(app), {
    result: now, crypto: app.crypto?.coins ? { ...app.crypto, wallets } : app.crypto,
    last: { cases: move(app.last.cases), accounts: move(app.last.accounts) }, path: app.path.map(step),
    marked: new Set(marks.filter(Boolean).map(({ type, id }) => `${type}:${id}`)),
  });
  settle(app.list);
}

/** Плохой файл не ломает приложение: показываем причину, а прежние данные остаются. */
function showError(text, name, problems = [], columns = COLUMNS) {
  Object.assign(app, { error: { text, name, columns, problems: problems.slice(0, 3) }, busy: false });
  draw();
}
