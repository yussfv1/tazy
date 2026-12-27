// Общее для всех отчётов. На экране это лист бумаги с кнопками сверху, а при печати остаётся только лист.
import { LEVELS } from '../core/score.js';
import { head } from '../dog/drawing.js';
import { drawGraph } from '../graph/draw.js';
import { layout } from '../graph/layout.js';
import { drawing, el } from '../ui/dom.js';
import { badge } from '../ui/score.js';
import { ENDING } from './content.js';

const PICTURE = 820; // такой ширины рисуем граф: на листе А4 его подписи выходят размером с обычный текст
const RIGHT = new Set(['Сумма', 'Получил', 'Отправил', 'Ушло', 'Пришло']);

/** @param buttons кнопки сверху, { title, onclick }. Первая главная */
export function sheet({ title, file, made, facts, scope }, { buttons, onClose }, ...blocks) {
  return el('section.report',
    { tabindex: -1, 'aria-label': 'Отчёт для печати', onkeydown: event => event.key === 'Escape' && onClose() },
    el('div.report-bar', null,
      buttons.map((button, i) => el('button',
        { type: 'button', class: i ? null : 'main', onclick: button.onclick },
        button.title)),
      el('button', { type: 'button', onclick: onClose }, 'Закрыть отчёт'),
      el('p', null, 'В окне печати выберите «Сохранить как PDF».')),
    el('article.sheet', null,
      el('header.report-head', null,
        el('p.report-brand', null, drawing(head(), '-4 -2 104 104', 'svg.logo'), 'Тазы'),
        el('h1', null, title),
        el('p', null, `${file}.`, el('br'), `${made}.`),
        el('dl', null, facts.map(({ value, name }) => el('div', null, el('dt', null, name), el('dd', null, value)))),
        el('p', null, el('strong', null, ENDING), el('br'), `Риск от 0 до 100: ${scale()}.`),
        scope && el('p', null, scope)),
      blocks));
}

/** Путь денег или связи счёта: тот же граф, что на экране. */
export const picture = graph => graph
  && el('div.report-picture', null, drawGraph(layout(graph, PICTURE), { paper: true }).svg);

/** Каждая строка лежит в своём tbody: так перевод и его причина не расходятся по разным страницам. */
export const table = (titles, bodies) => el('div.report-table', null, el('table', null,
  el('thead', null,
    el('tr', null, titles.map(title => el('th', { scope: 'col', class: RIGHT.has(title) && 'right' }, title)))),
  bodies));

export const transferTable = rows => table(['Операция', 'Когда', 'Откуда', 'Куда', 'Сумма', 'Город и способ', 'Риск'], rows.map(
  row =>
  el('tbody', null,
    el('tr', null, el('td', null, row.id), el('td', null, row.when), el('td', null, row.from), el('td', null, row.to),
      el('td.right', null, row.amount), el('td', null, row.place), el('td', null, badge(row.score))),
    row.reasons.length > 0 && el('tr.report-why', null, el('td', { colspan: 7 }, row.reasons.join('. '))))));

/** Дела списком: в начале отчёта все сразу, чтобы начальнику не листать, а в группе только её дела. */
export const caseList = cases => table(['Риск', 'Дело', 'Когда', 'Сумма'], cases.map(item =>
  el('tbody', null,
    el('tr', null, el('td', null, badge(item.score)),
      el('td', null, item.title),
      el('td', null, item.when),
      el('td.right', null, item.amount)),
    item.link && el('tr.report-why', null, el('td', { colspan: 4 }, item.link)))));

export const advice = text => el('p.report-advice', null, el('strong', null, 'Что сделать: '), text);
const scale = () => LEVELS.map((level, i) => `${level.from}–${i ? LEVELS[i - 1].from - 1 : 100} ${level.name}`)
  .reverse()
  .join(', ');
