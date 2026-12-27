// Лист отчёта по одному счёту.
import { el } from '../ui/dom.js';
import { badge, levelName } from '../ui/score.js';
import { caseList, picture, sheet, transferTable } from './sheet.js';

export function accountPage(report, handlers) {
  const { score, role, graph, traces, reasons, calm, unknown, questions, cases, transfers, more } = report;
  return sheet(report, handlers,
    el('section', null,
      el('header.report-score', null, badge(score, true),
        el('p', null, el('strong', null, levelName(score)), `, ${role}`)),
      picture(graph),
      el('p.report-note', null,
        'Слева те, кто платил этому счёту, справа те, кому платил он. Число в кружке это риск счёта.'),
      traces.map(text => el('p', null, text))),
    el('section.whole', null, el('h2', null, 'Что нашёл пёс'), facts(reasons), unknown && el('p', null, unknown)),
    calm.length > 0 && el('section.whole', null, el('h2', null, 'Что говорит в пользу владельца'), facts(calm)),
    questions.length > 0 && el('section.whole', null,
      el('h2', null, 'Что спросить по телефону'),
      el('ol', null, questions.map(text => el('li', null, text)))),
    cases.length > 0 && el('section', null, el('h2', null, 'Дела с этим счётом'), caseList(cases)),
    el('section', null, el('h2', null, 'Переводы этого счёта'),
      transferTable(transfers),
      more && el('p.report-note', null, more)));
}

/** У каждого факта стоят номера операций, чтобы его можно было проверить. */
const facts = list => el('ul', null,
  list.map(({ text, ids }) => el('li', null, text, ids && el('span.report-ids', null, ` ${ids}`))));
