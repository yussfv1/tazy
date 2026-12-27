// Отчёт по отмеченному: группы, дела, переводы и счета.
import { el } from '../ui/dom.js';
import { badge, levelName } from '../ui/score.js';
import { purse } from '../ui/purse.js';
import { advice, caseList, picture, sheet, table, transferTable } from './sheet.js';

export function reportPage(report, handlers) {
  const { groups, wallets, cases, transfers, accounts } = report;
  // единственная группа или кошелёк сами перечислят все дела
  const listed = groups.length + wallets.length === 1 && (groups[0]?.cases.length ?? wallets[0].cases) === cases.length;
  return sheet(report, handlers,
    cases.length > 1 && !listed && caseList(cases),
    groups.map(groupBlock),
    wallets.map(walletBlock),
    cases.map(caseBlock),
    transfers.length > 0 && el('section', null, el('h2', null, 'Отмеченные переводы'), transferTable(transfers)),
    accounts.length > 0 && el('section', null, el('h2', null, 'Отмеченные счета'), accountTable(accounts)));
}

const titleOf = ({ score, title, when }) => el('header', null, badge(score, true),
  el('div', null, el('h2', null, title), el('p', null, `${when}, ${levelName(score)}`)));

/** Группа: почему эти дела стоит проверить вместе. Сами дела идут ниже. */
const groupBlock = group => el('section.report-case', { class: group.cases.length <= 20 && 'whole' },
  titleOf(group),
  el('p', null, group.story),
  caseList(group.cases),
  advice(group.ask));

/** Кошелёк: какие дела на него привели и что именно совпало. */
const walletBlock = wallet => el('section.report-case', { class: wallet.rows.length <= 8 && 'whole' },
  el('header', null, purse(true), el('div', null, el('h2', null, wallet.title), el('p', null, wallet.when))),
  el('p', null, wallet.story),
  picture(wallet.graph),
  table(['Риск', 'Дело', 'Операция', 'Ушли из банка', 'Ушло', 'Пришло', 'На кошельке'], wallet.rows.map(row => el('tbody', null, el(
    'tr',
    null,
    el('td', null, badge(row.score)),
    el('td', null, row.title),
    el('td', null, row.id),
    el('td', null, row.when),
    el('td.right', null, row.sent),
    el('td.right', null, row.came),
    el('td', null, row.after))))),
  el('p.report-note', null, wallet.luck),
  advice(wallet.ask));

/** Дело до 20 переводов печатаем целиком на одной странице. Длинное начинается сразу и делится между строками. */
const caseBlock = item => el('section.report-case', { class: item.rows.length <= 20 && 'whole' },
  titleOf(item),
  el('p', null, item.story),
  item.now && el('p', null, el('strong', null, 'Где деньги: '), item.now),
  item.traces.map(text => el('p', null, text)),
  picture(item.graph),
  el('h3', null, `Почему оценка ${item.score} `,
    item.rows.length > 1 && el('span', null, `по самому подозрительному переводу, ${item.why.id}`)),
  el('ul', null, item.why.reasons.map(text => el('li', null, text))),
  transferTable(item.rows),
  item.more && el('p.report-note', null, item.more),
  advice(item.ask));

const accountTable = accounts => table(['Счёт', 'Кто это', 'Получил', 'Отправил', 'Риск'], accounts.map(account =>
  el('tbody', null,
    el('tr', null,
      el('td', null, account.id),
      el('td', null, account.role),
      el('td.right', null, account.received),
      el('td.right', null, account.sent),
      el('td', null, badge(account.score))),
    el('tr.report-why', null,
      el('td', { colspan: 5 }, account.reasons.join('. '), account.advice && advice(account.advice))))));
