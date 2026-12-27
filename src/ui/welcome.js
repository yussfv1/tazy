// Первый экран. Файла ещё нет: открыть свой, взять пример или пройти обучение.
import { COLUMNS } from '../core/csv.js';
import { go } from './app.js';
import { openExample } from './files.js';
import { app } from './state.js';
import { el } from './dom.js';
import { chooseFile } from './file-button.js';
import { hound } from './hound.js';
import { icon } from './icons.js';
import { openChat } from './chat.js';

export function welcome({ onTour, install }) {
  const link = (title, name, onclick) => el('button.quiet', { type: 'button', onclick }, icon(name), title);
  return el('section.welcome', null,
    el('div.welcome-middle', null,
      hound(app.error ? 'stand' : 'sit'),
      el('h1', null, 'Тазы'),
      el('p.lead', null, 'Найдёт подозрительные переводы в банковской выписке и покажет путь денег.'),
      errorBox(),
      el('div.welcome-actions', null,
        el('button.main', { type: 'button', onclick: () => chooseFile() }, 'Открыть файл CSV'),
        el('button', { type: 'button', onclick: () => openExample() }, 'Попробовать на примере')),
      el('p.hint', null, icon('lock'), 'Файл остаётся на вашем компьютере')),
    el('nav.welcome-links', { 'aria-label': 'Ещё' },
      link('Спросить Тазы', 'chat', openChat), link('Обучение', 'play', onTour),
      link('Точность', 'check', () => go('check')), link('Обмани пса', 'trick', () => go('trick')),
      install && link('Установить', 'save', install)));
}

/** Плохой файл: что именно не так и какие колонки нужны. */
export function errorBox() {
  const { error } = app;
  if (!error) return null;
  return el('div.trouble', { role: 'alert' },
    el('b', null, error.name ? `Не получилось открыть ${error.name}` : 'Не получилось открыть файл'),
    el('p', null, error.text),
    error.problems.length > 0 && problemList(error.problems),
    el('details', null, el('summary', null, 'Какие колонки нужны'),
      el('table', null,
        error.columns.map(column => el('tr', null, el('th', null, column.key),
          el('td', null, column.title, column.free && ' (можно без неё)'),
          el('td', null, column.example)))),
      error.columns === COLUMNS
        && el('p', null, 'Названия можно писать и по-русски: «Дата», «Отправитель», «Получатель», «Сумма».')));
}

export const problemList = problems => el('ul', null,
  problems.map(({ line, text }) => el('li', null, `Строка ${line}: ${text}`)));

export const reading = () => el('section.welcome', null,
  el('div.welcome-middle', { role: 'status' }, hound('sniff'), el('p.lead', null, 'Читаю файл')));
