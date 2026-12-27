// Состояние приложения: какой файл открыт, что нашёл пёс и на что смотрит человек. Меняет его app.js.
export const TABS = ['cases', 'danger', 'accounts', 'rows', 'dog', 'check', 'trick', 'rules'];

export const app = {
  tab: 'cases',
  file: null,          // имя открытого файла
  example: false,      // это наш пример, а не файл человека
  handle: null,        // ручка файла на диске: по ней пёс замечает новые строки (есть не во всех браузерах)
  result: null,        // всё, что нашёл пёс: rows, accounts, cases, summary
  problems: [],        // строки файла, которые не удалось прочитать
  problemCount: 0,
  absent: [],          // каких колонок в файле нет: пёс читает его и без них, но видит меньше
  error: null,         // почему файл не открылся
  crypto: null,        // второй файл с кошельками: { file, coins, wallets, problemCount } или { file, error }
  busy: false,
  list: 'case',        // какой список стоит на экране «Дела»: 'case', 'group' или 'wallet'
  focus: null,         // что открыто: { type: 'case' | 'group' | 'wallet' | 'account', id }. Вокруг этого построен граф
  selected: null,      // на что нажали на графе: { type: 'row' | 'account' | 'wallet', id }. null: объясняем всё дело
  inside: false,       // на телефоне список и дело занимают весь экран по очереди: true, когда открыто дело
  last: {},            // что смотрели на каждом экране в прошлый раз
  path: [],            // откуда сюда пришли: [{ tab, focus, selected, inside }]
  marked: new Set(),   // что человек отметил для проверки: «case:3», «row:T000743», «account:ACC0162»
  saved: true,         // попали ли эти отметки в отчёт: если нет, перед закрытием спросим
};

/** Как было до того, как открыли файл. */
export const EMPTY = {
  file: null, example: false, handle: null, result: null, problems: [], problemCount: 0, absent: [], crypto: null, busy: false,
  focus: null, selected: null, saved: true,
};

export function find({ type, id }) {
  if (type === 'case') return app.result.cases.find(item => item.number === id);
  if (type === 'group') return app.result.groups.find(item => item.number === id);
  if (type === 'row') return app.result.rows.find(row => row.id === id);
  if (type === 'wallet') return app.crypto?.wallets?.find(wallet => wallet.id === id);
  return app.result.accounts.get(id);
}
