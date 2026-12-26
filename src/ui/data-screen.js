// Экран «Данные»: открыть файл, увидеть главные числа, ошибки в строках и саму таблицу.
import { COLUMNS } from '../core/csv.js';
import { money, number, period, plural, stamp } from '../core/words.js';
import { meadow } from '../dog/meadow.js';
import { canWatch, pickFile } from '../dog/watch-file.js';
import { app, go, openExample, openFile, openHandle } from './app.js';
import { el } from './dom.js';
import { dataTable } from './table.js';

export const dataScreen = () => (app.result ? loaded() : start());

/** Кнопка выбора файла. Edge и Chrome открывают его так, что пёс потом сможет заметить новые строки. Остальным хватает обычного input. */
export function fileButton(title, style = 'button.main', tab = 'data') {
  const input = el('input', { type: 'file', accept: '.csv,text/csv', hidden: true, onchange: () => input.files[0] && openFile(input.files[0], null, tab) });
  const choose = async () => {
    if (!canWatch()) return input.click();
    try {
      const handle = await pickFile();
      if (handle) await openHandle(handle, tab);
    } catch { input.click(); }
  };
  return el('span', null, el(style, { type: 'button', onclick: choose }, title), input);
}

function start() {
  const field = meadow();
  const screen = el('section.start', null, field.node,
    el('div.start-text', null,
      el('h1', null, 'Тазы идёт по следу денег'),
      el('p', null, 'Дайте псу файл с переводами. Он найдёт цепочки, кольца и другие странности и объяснит каждую простыми словами.'),
      el('div.actions', null, fileButton('Выбрать файл CSV'), el('button', { type: 'button', onclick: openExample }, 'Открыть пример')),
      errorBox(),
      el('p.hint', null, 'Можно просто перетащить файл сюда. Он останется на вашем компьютере: приложение никуда его не отправляет.')));
  screen.addEventListener('dragenter', () => field.wake(true));
  screen.addEventListener('dragleave', event => { if (!screen.contains(event.relatedTarget)) field.wake(false); });
  return screen;
}

function errorBox() {
  if (!app.error) return null;
  return el('div.error', { role: 'alert' },
    el('strong', null, app.error.name ? `Не получилось открыть ${app.error.name}` : 'Не получилось открыть файл'),
    el('p', null, app.error.text),
    app.error.problems.length > 0 && problemList(app.error.problems),
    el('details', null, el('summary', null, 'Какие колонки нужны'),
      el('table.columns', null, COLUMNS.map(column => el('tr', null, el('th', null, column.key), el('td', null, column.title), el('td', null, column.example))))));
}

function loaded() {
  const { rows, summary, cases } = app.result;
  const table = dataTable({ rows, onRow: row => go('risks', { selected: { type: 'row', id: row.id } }), columns: [
    { title: 'Операция', sort: row => row.id, show: row => row.id },
    { title: 'Дата и время', sort: row => row.time, show: row => stamp(row.time) },
    { title: 'Отправитель', sort: row => row.from, show: row => row.from },
    { title: 'Получатель', sort: row => row.to, show: row => row.to },
    { title: 'Сумма', sort: row => row.amount, show: row => money(row.amount), right: true },
    { title: 'Канал', sort: row => row.channel, show: row => row.channel },
    { title: 'Город', sort: row => row.city, show: row => row.city },
    { title: 'Возраст счёта, дней', sort: row => row.age ?? -1, show: row => (row.age === null ? 'нет данных' : number(row.age)), right: true },
  ] });

  const search = event => {
    const words = event.target.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    table.show(words.length ? rows.filter(row => {
      const text = `${row.id} ${row.from} ${row.to} ${row.city} ${row.channel} ${row.amount} ${stamp(row.time)}`.toLowerCase();
      return words.every(word => text.includes(word));
    }) : rows);
  };

  return el('section.page', null,
    errorBox(),
    el('div.title-row', null, el('h1', null, app.file), fileButton('Открыть другой файл', 'button')),
    el('dl.facts', null,
      fact(number(summary.count), plural(summary.count, 'перевод', 'перевода', 'переводов').split('\u00A0').at(-1)),
      fact(number(summary.accounts), plural(summary.accounts, 'счёт', 'счёта', 'счетов').split('\u00A0').at(-1)),
      fact(money(summary.amount), 'общая сумма'),
      fact(period(summary.from, summary.to), 'период')),
    el('div.found', null,
      el('p', null, cases.length
        ? `Пёс взял след: ${plural(cases.length, 'дело', 'дела', 'дел')}, ${cases.length % 10 === 1 && cases.length % 100 !== 11 ? 'в нём' : 'в них'} ${plural(summary.suspicious, 'подозрительный перевод', 'подозрительных перевода', 'подозрительных переводов')}.`
        : 'Пёс ничего подозрительного не учуял.'),
      el('button.main', { type: 'button', onclick: () => go('risks') }, 'Смотреть риски')),
    skipped(),
    el('div.title-row', null, el('h2', null, 'Все переводы'),
      el('input', { type: 'search', placeholder: 'Счёт, операция, город, сумма', 'aria-label': 'Поиск по таблице', oninput: search })),
    table.node);
}

const problemList = problems => el('ul', null, problems.map(({ line, text }) => el('li', null, `Строка ${line}: ${text}`)));

const fact = (value, name) => el('div', null, el('dt', null, name), el('dd', null, value));

function skipped() {
  if (!app.problemCount) return null;
  return el('details.skipped', null,
    el('summary', null, `Не прочитал ${plural(app.problemCount, 'строку', 'строки', 'строк')}, остальные в порядке`),
    problemList(app.problems),
    app.problemCount > app.problems.length && el('p', null, `И ещё ${plural(app.problemCount - app.problems.length, 'строка', 'строки', 'строк')}.`));
}
