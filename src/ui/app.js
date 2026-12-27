// Состояние приложения и переходы между экранами.
// Номера счетов в адресную строку не пишем: выбор лежит в памяти вкладки, поэтому «Назад» работает, а в истории браузера чисто.
import { analyze } from '../core/analyze.js';
import { decodeFile, readTransactions } from '../core/csv.js';
import { findWallets, walletsFrom } from '../crypto/match.js';
import { looksLikeCoins, readCoins } from '../crypto/read.js';

export const TABS = ['data', 'risks', 'graph', 'dog', 'check', 'rules'];
const FREE = ['data', 'dog', 'check', 'rules']; // эти экраны работают и без файла
const MAX_PATH = 9;

export const app = {
  tab: 'data',
  file: null,          // имя открытого файла
  handle: null,        // ручка файла на диске: по ней пёс замечает новые строки (есть не во всех браузерах)
  result: null,        // всё, что нашёл пёс: rows, accounts, cases, summary
  problems: [],        // строки файла, которые не удалось прочитать
  problemCount: 0,
  error: null,         // почему файл не открылся
  crypto: null,        // второй файл с кошельками: { file, coins, wallets, problemCount } или { file, error }
  busy: false,
  selected: null,      // что показано в карточке: { type: 'case' | 'group' | 'row' | 'account' | 'wallet', id }
  path: [],            // через какие карточки сюда пришли, чтобы по ним вернуться
  focus: null,         // вокруг чего построен граф: { type: 'case' | 'group' | 'account' | 'wallet', id }
  marked: new Set(),   // что человек отметил для проверки: «case:3», «row:T000743», «account:ACC0162»
  saved: true,         // попали ли эти отметки в отчёт: если нет, перед закрытием вкладки спросим
};

let draw = () => {};
const openers = [], opened = () => { for (const callback of openers) callback(); };
let fresh = null; // строки, которые дописали в файл, а на экранах их ещё нет
export const onChange = callback => { draw = callback; };
/** Отметку поставили из окошка пса: обновляем экран, если на нём её видно. */
export const redraw = () => { if (app.tab !== 'dog') draw(); };
/** Открыли другой файл или всё забыли. */
export const onOpen = callback => { openers.push(callback); };

/** Открыть экран и, если нужно, поменять выбор: go('graph', { focus: { type: 'case', id: 3 } }) */
export function go(tab, changes = {}) {
  const path = changes.path ?? (changes.selected === undefined ? app.path : []);
  Object.assign(app, changes, { tab, path });
  applyRows();
  history.pushState({ tab, selected: app.selected, focus: app.focus, path: app.path }, '', `#${tab}`);
  draw();
}

/** Показать в карточке дело, перевод или счёт. */
export const select = (type, id) => go(app.tab, { selected: { type, id } });

/** Открыть карточку из другой карточки. Запоминаем дорогу: список слева не меняется, а сверху есть «назад». */
export const dive = (type, id) => go(app.tab, { selected: { type, id }, path: [...app.path, app.selected ?? app.focus].filter(Boolean).slice(-MAX_PATH) });

/** Вернуться к предыдущей карточке. */
export const goBack = () => go(app.tab, { selected: app.path.at(-1), path: app.path.slice(0, -1) });

export function openFromAddress(state) {
  const tab = state?.tab ?? location.hash.slice(1);
  app.tab = (app.result ? TABS : FREE).includes(tab) ? tab : 'data';
  const alive = target => (target && (!target.id || find(target)) ? target : null); // дело могло исчезнуть, если файл уже другой
  app.selected = app.result ? alive(state?.selected) : null;
  app.focus = app.result ? alive(state?.focus) : null;
  app.path = app.result ? (state?.path ?? []).filter(alive) : [];
  draw();
}

/** tab: на каком экране остаться после открытия. */
export const openFile = async (file, handle = null, tab = 'data') => openText(decodeFile(await file.arrayBuffer()), file.name, handle, tab);
export const openHandle = async (handle, tab) => openFile(await handle.getFile(), handle, tab);

export async function openExample() {
  const answer = await fetch('data/transactions.csv');
  if (!answer.ok) return showError('Не нашёл файл с примером: data/transactions.csv');
  return openText(decodeFile(await answer.arrayBuffer()), 'transactions.csv');
}

export async function openText(text, name, handle = null, tab = 'data') {
  if (looksLikeCoins(text)) {
    return app.result ? openCoins(text, name) : showError('Это файл с кошельками. Сначала откройте банковские переводы, а его добавьте вторым.', name);
  }
  app.busy = true;
  draw();
  await new Promise(done => setTimeout(done, 30)); // даём экрану показать «Читаю», потом считаем
  try {
    const { rows, problems, problemCount, error } = readTransactions(text);
    if (error) return showError(error, name, problems);
    openRows(rows, name, { problems, problemCount, handle, tab });
  } catch (problem) {
    console.error(problem);
    showError('Внутри приложения что-то сломалось на этом файле. Прежние данные на месте.', name);
  }
}

/** Второй файл: переводы на кошельки. Оценки он не меняет, только показывает, куда деньги ушли из банка. */
export function openCoins(text, name, example = false) {
  const { rows: coins, error, problemCount, problems } = readCoins(text);
  app.crypto = error ? { file: name, error, problems: problems.slice(0, 5) } : { file: name, coins, wallets: findWallets(app.result, coins), problemCount, example };
  go('data');
}

export async function openCoinsExample() {
  const answer = await fetch('data/crypto.csv');
  openCoins(answer.ok ? decodeFile(await answer.arrayBuffer()) : '', 'crypto.csv', true);
}

/** Убрать второй файл. Если смотрели на кошелёк, показывать больше нечего. */
export function forgetCoins() {
  app.crypto = null;
  for (const key of [...app.marked]) if (key.startsWith('wallet:')) app.marked.delete(key);
  const gone = target => (target?.type === 'wallet' ? null : target);
  go('data', { selected: gone(app.selected), focus: gone(app.focus), path: [] });
}

/** Кошельки, на которые привели эти переводы: [{ wallet, links }] */
export const walletsOf = rows => walletsFrom(app.crypto?.wallets ?? [], rows);

export function openRows(rows, name, { problems = [], problemCount = 0, handle = null, tab = 'data' } = {}) {
  fresh = null;
  Object.assign(app, { file: name, handle, result: analyze(rows), problems, problemCount, error: null, busy: false, crypto: null, marked: new Set(), saved: true });
  opened();
  go(tab, { selected: null, focus: null });
}

/** «Пёс, забудь всё»: как будто файл не открывали. */
export function forgetFile() {
  fresh = null;
  Object.assign(app, { file: null, handle: null, result: null, problems: [], problemCount: 0, error: null, crypto: null, marked: new Set(), saved: true });
  opened();
  go(app.tab, { selected: null, focus: null });
}

/** В файл дописали строки. Если человек сейчас работает с экраном, не дёргаем его: пересчитаем при следующем нажатии. */
export function updateRows(rows) {
  fresh = rows;
  if (!document.hidden && app.tab !== 'dog') return;
  applyRows();
  draw();
}

/** После пересчёта номера дел сдвигаются, поэтому выбор и отметки человека переносим на те же самые дела. */
export function applyRows() {
  if (!fresh) return;
  const old = app.result, now = analyze(fresh);
  const wallets = app.crypto?.coins ? findWallets(now, app.crypto.coins) : [];
  fresh = null;
  const has = ({ rows }, { id }) => rows.some(row => row.id === id);
  const move = target => {
    if (target?.type === 'case') {
      const { kind, rows: [first] } = old.cases.find(item => item.number === target.id);
      const same = now.cases.find(item => item.kind === kind && has(item, first)) ?? now.cases.find(item => has(item, first));
      return same ? { type: 'case', id: same.number } : null;
    }
    if (target?.type === 'group') {
      const { shared } = old.groups.find(group => group.number === target.id);
      const same = now.groups.find(group => group.shared.some(({ id }) => id === shared[0].id));
      return same ? { type: 'group', id: same.number } : null;
    }
    if (target?.type === 'wallet') return wallets.some(({ id }) => id === target.id) ? target : null;
    return target;
  };
  const marks = [...app.marked].map(key => move(fromKey(key)));
  Object.assign(app, {
    result: now, crypto: app.crypto?.coins ? { ...app.crypto, wallets } : app.crypto, selected: app.selected?.id ? move(app.selected) : app.selected, focus: move(app.focus),
    path: app.path.map(move).filter(Boolean),
    marked: new Set(marks.filter(Boolean).map(({ type, id }) => `${type}:${id}`)),
  });
}

/** Отметка обратно в цель: «case:6» это дело №6. В номере кошелька двоеточие бывает своё, поэтому режем только по первому. */
function fromKey(key) {
  const cut = key.indexOf(':'), type = key.slice(0, cut), id = key.slice(cut + 1);
  return { type, id: type === 'case' || type === 'group' ? Number(id) : id };
}

/** Плохой файл не ломает приложение: показываем причину, а прежние данные остаются. */
function showError(text, name, problems = []) {
  Object.assign(app, { error: { text, name, problems: problems.slice(0, 5) }, busy: false });
  go('data');
}

export function find({ type, id }) {
  if (type === 'case') return app.result.cases.find(item => item.number === id);
  if (type === 'group') return app.result.groups.find(item => item.number === id);
  if (type === 'row') return app.result.rows.find(row => row.id === id);
  if (type === 'wallet') return app.crypto?.wallets?.find(wallet => wallet.id === id);
  return app.result.accounts.get(id);
}

export const isMarked = (type, id) => app.marked.has(`${type}:${id}`);

export function setMark(type, id, on) {
  app.saved = false;
  if (on) app.marked.add(`${type}:${id}`); else app.marked.delete(`${type}:${id}`);
}

export function toggleMark(type, id) {
  setMark(type, id, !isMarked(type, id));
  draw();
}
