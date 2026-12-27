// Открытие файлов: переводы, кошельки, пример. Плохой файл ничего не портит: прежние данные остаются на экране.
import { analyze } from '../core/analyze.js';
import { COLUMNS, readTransactions } from '../core/csv.js';
import { printOf } from '../core/ledger.js';
import { forgetTexts } from '../core/search.js';
import { decodeFile } from '../core/table.js';
import { findWallets } from '../crypto/match.js';
import { COIN_COLUMNS, looksLikeCoins, readCoins } from '../crypto/read.js';
import { dropFresh, go, refresh } from './app.js';
import { ownFile } from './own-file.js';
import { app, EMPTY } from './state.js';

const openers = [], opened = () => { dropFresh(); for (const callback of openers) callback(); };
/** Открыли другой файл или всё забыли. */
export const onOpen = callback => { openers.push(callback); };

let permit = async () => true;
/** callback решает, можно ли стереть отметки, которые ещё не попали в отчёт. */
export const onLosingMarks = callback => { permit = callback; };
/** Отметки живут, пока открыт этот файл. Перед другим файлом спрашиваем, а с примером терять нечего. */
export const mayReplace = async () => !app.marked.size || app.saved || app.example || permit();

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
    const { rows, problems, problemCount, absent, error } = readTransactions(text);
    if (error) return showError(error, name, problems);
    openRows(rows, name, { problems, problemCount, absent, handle, tab, example, ...changes });
  });
}

/** Сначала даём экрану показать «Читаю файл», потом считаем. Ошибка внутри приложения прежние данные не портит. */
async function calmly(name, work) {
  app.busy = true;
  refresh();
  await new Promise(done => setTimeout(done, 30));
  try { await work(); } catch (problem) {
    console.error(problem);
    showError('Внутри приложения что-то сломалось на этом файле. Прежние данные на месте.', name);
  }
}

/**
 * Второй файл: переводы на кошельки. Оценки он не меняет, только показывает, куда деньги ушли из банка.
 * Отметки остаются у тех кошельков, про которые в новом файле сказано то же самое.
 */
async function openCoins(text, name, example = false) {
  const { rows: coins, error, problemCount, problems } = readCoins(text);
  app.busy = false;
  if (error && app.crypto?.coins)
    return showError(`${error} Прежний файл с кошельками на месте.`, name, problems, COIN_COLUMNS);
  const wallets = error ? [] : findWallets(app.result, coins), lost = lostMarks(wallets);
  if (lost.length && !app.crypto.example && !(await mayReplace())) return refresh();
  for (const key of lost) app.marked.delete(key);
  forgetTexts();
  app.crypto = error
    ? { file: name, error, problems: problems.slice(0, 3) }
    : { file: name, coins, wallets, problemCount, example };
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

/** Отметки кошельков, которых в новом файле нет или про которые там сказано другое. */
function lostMarks(wallets) {
  const aboutOf = ({ id, links }) => `${id} ${links.map(({ row, coin }) => `${row.id} ${coin.time} ${coin.amount}`)}`;
  const now = new Set(wallets.map(aboutOf)), old = app.crypto?.wallets ?? [];
  const same = new Set(old.filter(wallet => now.has(aboutOf(wallet))).map(({ id }) => `wallet:${id}`));
  return [...app.marked].filter(key => key.startsWith('wallet:') && !same.has(key));
}

/** Убрать второй файл. Если смотрели на кошелёк, показывать больше нечего. */
export async function forgetCoins() {
  const lost = lostMarks([]);
  if (lost.length && !app.crypto.example && !(await mayReplace())) return;
  for (const key of lost) app.marked.delete(key);
  app.crypto = null;
  forgetTexts();
  if (app.last.cases?.type === 'wallet') delete app.last.cases;
  go('cases', { list: 'case', selected: null, focus: app.focus?.type === 'wallet' ? null : app.focus });
}

export function openRows(rows, name, { tab = 'cases', focus = null, ...rest } = {}) {
  Object.assign(app, EMPTY, rest, { file: name, result: analyze(rows), marked: new Set(), last: {} });
  opened();
  // дел нет: показываем сразу все переводы
  go(tab === 'cases' && !app.result.cases.length ? 'rows' : tab, { focus, selected: null });
}

/** На время обучения откладываем файл человека вместе с отметками, а потом возвращаем. */
export const putAside = () => ({ ...app });
export function bringBack(own) {
  Object.assign(app, own);
  opened();
  go(own.tab, { focus: own.focus, selected: own.selected, inside: own.inside, list: own.list });
}

/** «Пёс, забудь всё»: как будто файл не открывали. */
export function forgetFile() {
  Object.assign(app, EMPTY, { marked: new Set(), last: {} });
  opened();
  go('cases');
}

/** Закрыли сообщение об ошибке. */
export const closeError = () => { app.error = null; refresh(); };

/** Плохой файл не ломает приложение: показываем причину, а прежние данные остаются. */
function showError(text, name, problems = [], columns = COLUMNS) {
  Object.assign(app, { error: { text, name, columns, problems: problems.slice(0, 3) }, busy: false });
  refresh();
}
