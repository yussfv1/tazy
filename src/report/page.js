// Страница отчёта. На экране она похожа на лист бумаги, а при печати остаётся только этот лист.
import { LEVELS } from '../core/score.js';
import { standing } from '../dog/drawing.js';
import { el } from '../ui/dom.js';
import { badge, levelName } from '../ui/score.js';
import { ENDING } from './content.js';

export function reportPage(report, { onPrint, onClose }) {
  const { groups, cases, transfers, accounts } = report;
  const listed = groups.length === 1 && groups[0].cases.length === cases.length; // единственная группа сама перечислит все дела
  return el('section.report', { tabindex: -1, 'aria-label': 'Отчёт для печати', onkeydown: event => event.key === 'Escape' && onClose() },
    el('div.report-bar', null,
      el('button.main', { type: 'button', onclick: onPrint }, 'Сохранить как PDF'),
      el('button', { type: 'button', onclick: onClose }, 'Закрыть отчёт'),
      el('p', null, 'В окне печати выберите «Сохранить как PDF».')),
    el('article.sheet', null,
      head(report),
      cases.length > 1 && !listed && caseList(cases),
      groups.map(groupBlock),
      cases.map(caseBlock),
      transfers.length > 0 && el('section', null, el('h2', null, 'Отмеченные переводы'), transferTable(transfers)),
      accounts.length > 0 && el('section', null, el('h2', null, 'Отмеченные счета'), accountTable(accounts)),
      el('footer', null,
        el('p', null, `Риск от 0 до 100: ${scale()}.`),
        el('p.report-ending', null, ENDING))));
}

function head({ file, made, facts, scope }) {
  const dog = el('svg', { viewBox: '24 -122 78 62', 'aria-hidden': 'true' });
  dog.innerHTML = standing();
  return el('header.report-head', null,
    el('p.report-brand', null, dog, 'Тазы'),
    el('h1', null, 'Отчёт о подозрительных переводах'),
    el('p', null, `${file}.`, el('br'), `${made}.`),
    el('dl', null, facts.map(({ value, name }) => el('div', null, el('dt', null, name), el('dd', null, value)))),
    el('p', null, scope));
}

/** Дела списком: в начале отчёта все сразу, чтобы начальнику не листать, а в группе только её дела. */
const caseList = cases => table(['Риск', 'Дело', 'Когда', 'Сумма'], cases.map(item =>
  el('tbody', null,
    el('tr', null, el('td', null, badge(item.score)), el('td', null, item.title), el('td', null, item.when), el('td.right', null, item.amount)),
    item.link && el('tr.report-why', null, el('td', { colspan: 4 }, item.link)))));

const titleOf = ({ score, title, when }) => el('header', null, badge(score, true),
  el('div', null, el('h2', null, title), el('p', null, `${when}, ${levelName(score)}`)));

/** Группа: почему эти дела стоит проверить вместе. Сами дела идут ниже. */
const groupBlock = group => el('section.report-case', { class: group.cases.length <= 20 && 'whole' },
  titleOf(group),
  el('p', null, group.story),
  caseList(group.cases),
  advice(group.ask));

/** Дело до 20 переводов печатаем целиком на одной странице. Длинное начинается сразу и делится между строками. */
const caseBlock = item => el('section.report-case', { class: item.rows.length <= 20 && 'whole' },
  titleOf(item),
  el('p', null, item.story),
  el('h3', null, `Почему оценка ${item.score} `, item.rows.length > 1 && el('span', null, `по самому подозрительному переводу, ${item.why.id}`)),
  el('ul', null, item.why.reasons.map(text => el('li', null, text))),
  transferTable(item.rows),
  item.more && el('p.report-note', null, item.more),
  advice(item.ask));

const transferTable = rows => table(['Операция', 'Когда', 'Откуда', 'Куда', 'Сумма', 'Город и способ', 'Риск'], rows.map(row =>
  el('tbody', null,
    el('tr', null, el('td', null, row.id), el('td', null, row.when), el('td', null, row.from), el('td', null, row.to),
      el('td.right', null, row.amount), el('td', null, row.place), el('td', null, badge(row.score))),
    row.reasons.length > 0 && el('tr.report-why', null, el('td', { colspan: 7 }, row.reasons.join('. '))))));

const accountTable = accounts => table(['Счёт', 'Кто это', 'Получил', 'Отправил', 'Риск'], accounts.map(account =>
  el('tbody', null,
    el('tr', null, el('td', null, account.id), el('td', null, account.role), el('td.right', null, account.received), el('td.right', null, account.sent), el('td', null, badge(account.score))),
    el('tr.report-why', null, el('td', { colspan: 5 }, account.reasons.join('. '), account.advice && advice(account.advice))))));

/** Каждая строка лежит в своём tbody: так перевод и его причина не расходятся по разным страницам. */
const table = (titles, bodies) => el('div.report-table', null, el('table', null,
  el('thead', null, el('tr', null, titles.map(title => el('th', { scope: 'col', class: RIGHT.has(title) && 'right' }, title)))), bodies));
const RIGHT = new Set(['Сумма', 'Получил', 'Отправил']);

const advice = text => el('p.report-advice', null, el('strong', null, 'Что сделать: '), text);
const scale = () => LEVELS.map((level, i) => `${level.from}–${i ? LEVELS[i - 1].from - 1 : 100} ${level.name}`).reverse().join(', ');
