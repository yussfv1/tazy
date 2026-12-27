// Таблица переводов. Одна и та же на экране «Переводы» и под каждым делом.
import { channelName, dayAndClock, money, number } from '../core/words.js';
import { el } from './dom.js';
import { dataTable } from './table.js';
import { badge } from './score.js';

const COLUMNS = [
  { title: 'Риск', sort: row => row.risk.score, show: row => badge(row.risk.score), down: true },
  { title: 'Когда', sort: row => row.time, show: row => dayAndClock(row.time), wrap: true },
  { title: 'Откуда', sort: row => row.from, show: row => row.from },
  { title: 'Куда', sort: row => row.to, show: row => row.to },
  { title: 'Сумма', sort: row => row.amount, show: row => money(row.amount), right: true },
  { title: 'Почему', sort: row => row.risk.reasons[0].text, show: row => why(row.risk), style: 'why' },
  { title: 'Канал', sort: row => channelName(row.channel), show: row => channelName(row.channel), rare: true },
  { title: 'Город', sort: row => row.city, show: row => row.city, rare: true },
  { title: 'Дней счёту', sort: row => row.age ?? -1, show: row => (row.age === null ? '' : number(row.age)), right: true, rare: true },
  { title: 'Операция', sort: row => row.id, show: row => row.id },
];

/** Главная причина. Остальные человек увидит, когда нажмёт на строку. */
const why = ({ reasons: [{ text }] }) => el('span', { title: text }, text);

/** Узел таблицы и show(строки), чтобы показать другие. Сверху самые опасные. */
export const rowsTable = (rows, { memory, ...options }) => {
  if (!memory.sorted) Object.assign(memory, { sorted: COLUMNS[0], down: true });
  return dataTable({ columns: COLUMNS, rows, memory, ...options });
};
/** Таблица под делом: переводы по порядку, как шли деньги. */
export const rowTable = (rows, options) => dataTable({ columns: COLUMNS, rows, pageSize: 25, ...options }).node;
