// Состояние приложения и переходы между экранами.
// Номера счетов в адресную строку не пишем: выбор лежит в памяти вкладки, поэтому «Назад» работает, а в истории браузера чисто.
import { analyze } from '../core/analyze.js';
import { decodeFile, readTransactions } from '../core/csv.js';

export const TABS = ['data', 'risks', 'graph', 'check', 'rules'];
const FREE = ['data', 'check', 'rules']; // эти экраны работают и без файла

export const app = {
  tab: 'data',
  file: null,          // имя открытого файла
  handle: null,        // ручка файла на диске: по ней пёс замечает новые строки (есть не во всех браузерах)
  result: null,        // всё, что нашёл пёс: rows, accounts, cases, summary
  problems: [],        // строки файла, которые не удалось прочитать
  problemCount: 0,
  error: null,         // почему файл не открылся
  busy: false,
  selected: null,      // что показано в карточке: { type: 'case' | 'group' | 'row' | 'account', id }
  focus: null,         // вокруг чего построен граф: { type: 'case' | 'group' | 'account', id }
  marked: new Set(),   // что человек отметил для проверки: «case:3», «row:T000743», «account:ACC0162»
};

let draw = () => {};
export const onChange = callback => { draw = callback; };

/** Открыть экран и, если нужно, поменять выбор: go('graph', { focus: { type: 'case', id: 3 } }) */
export function go(tab, changes = {}) {
  Object.assign(app, changes, { tab });
  history.pushState({ tab, selected: app.selected, focus: app.focus }, '', `#${tab}`);
  draw();
}

/** Показать в карточке дело, перевод или счёт. */
export const select = (type, id) => go(app.tab, { selected: { type, id } });

export function openFromAddress(state) {
  const tab = state?.tab ?? location.hash.slice(1);
  app.tab = (app.result ? TABS : FREE).includes(tab) ? tab : 'data';
  app.selected = state?.selected ?? null;
  app.focus = state?.focus ?? null;
  draw();
}

export const openFile = async (file, handle = null) => openText(decodeFile(await file.arrayBuffer()), file.name, handle);
export const openHandle = async handle => openFile(await handle.getFile(), handle);

export async function openExample() {
  const answer = await fetch('data/transactions.csv');
  if (!answer.ok) return showError('Не нашёл файл с примером: data/transactions.csv');
  return openText(decodeFile(await answer.arrayBuffer()), 'transactions.csv');
}

export async function openText(text, name, handle = null) {
  app.busy = true;
  draw();
  await new Promise(done => setTimeout(done, 30)); // даём экрану показать «Читаю», потом считаем
  try {
    const { rows, problems, problemCount, error } = readTransactions(text);
    if (error) return showError(error, name, problems);
    openRows(rows, name, { problems, problemCount, handle });
  } catch (problem) {
    console.error(problem);
    showError('Внутри приложения что-то сломалось на этом файле. Прежние данные на месте.', name);
  }
}

export function openRows(rows, name, { problems = [], problemCount = 0, handle = null } = {}) {
  Object.assign(app, { file: name, handle, result: analyze(rows), problems, problemCount, error: null, busy: false, marked: new Set() });
  go('data', { selected: null, focus: null });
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
  return app.result.accounts.get(id);
}

export const isMarked = (type, id) => app.marked.has(`${type}:${id}`);

export function toggleMark(type, id) {
  const key = `${type}:${id}`;
  if (!app.marked.delete(key)) app.marked.add(key);
  draw();
}
