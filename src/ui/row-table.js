// Таблица переводов. Одна и та же на экране «Переводы» и под каждым делом.
import { channelName, dayAndClock, money, number } from '../core/words.js';
import { el } from './dom.js';
import { dataTable } from './table.js';
import { badge } from './score.js';
import { app } from './state.js';

// key: из какой колонки файла это взято. Если её в файле нет, столбец не показываем
const COLUMNS = [
  { name: 'risk', title: 'Риск', sort: row => row.risk.score, show: row => badge(row.risk.score), down: true },
  { name: 'when', title: 'Когда', sort: row => row.time, show: row => dayAndClock(row.time) },
  { name: 'from', title: 'Откуда', sort: row => row.from, show: row => row.from },
  { name: 'to', title: 'Куда', sort: row => row.to, show: row => row.to },
  { name: 'sum', title: 'Сумма', sort: row => row.amount, show: row => money(row.amount), right: true },
  { name: 'why', title: 'Почему', sort: row => row.risk.reasons[0].text, show: row => why(row.risk) },
  {
    key: 'channel', title: 'Канал', sort: row => channelName(row.channel), show: row => channelName(row.channel), rare: true,
  },
  { key: 'city', title: 'Город', sort: row => row.city, show: row => row.city, rare: true },
  {
    key: 'sender_account_age_days', title: 'Дней счёту', sort: row => row.age ?? -1, show: row => (row.age === null ? '' : number(row.age)),
    right: true, rare: true,
  },
  { name: 'id', title: 'Операция', sort: row => row.id, show: row => row.id },
];

const shown = () => COLUMNS.filter(({ key }) => !app.absent.includes(key));

/** Главная причина. Остальные человек увидит, когда нажмёт на строку. */
const why = ({ reasons: [{ text }] }) => el('span', { title: text }, text);

/** Узел таблицы и show(строки), чтобы показать другие. Сверху самые опасные. */
export const rowsTable = (rows, { memory, ...options }) => {
  if (!memory.sorted) Object.assign(memory, { sorted: COLUMNS[0], down: true });
  return dataTable({ columns: shown(), rows, memory, ...options });
};
/**
 * Таблица под делом: переводы по порядку, как шли деньги. Если причина у всех одна, она уже написана выше, и
 * столбец не нужен.
 */
export function rowTable(rows, options) {
  const same = rows.length > 1 && rows.every(({ risk }) => risk.reasons[0].text === rows[0].risk.reasons[0].text);
  return dataTable({
    columns: shown().filter(({ name }) => !(same && name === 'why')),
    rows,
    pageSize: 25,
    ...options,
  }).node;
}
