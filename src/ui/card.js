// Карточка справа: всё про одно дело, один перевод или один счёт.
import { dayAndClock, money, number, plural, transfers } from '../core/words.js';
import { distinct, total } from '../core/ledger.js';
import { app, find, go, isMarked, select, toggleMark } from './app.js';
import { badge, levelName } from './score.js';
import { explainBox } from './explain-box.js';
import { el } from './dom.js';

const CHANNELS = { mobile: 'телефон', atm: 'банкомат', card: 'карта', web: 'сайт' };

export function card(selected) {
  const item = selected && app.result && find(selected);
  if (!item) return null;
  return { case: caseCard, group: groupCard, row: rowCard, account: accountCard }[selected.type](item);
}

function groupCard(group) {
  return el('article.card', null,
    head(group.score, group.title, group.when),
    el('p.story', null, group.story),
    advice(group.ask),
    buttons('group', group.number),
    el('h3', null, 'Дела по порядку'),
    el('ol.rows', null, group.cases.map(item => el('li', null, el('button', { type: 'button', onclick: () => select('case', item.number) },
      badge(item.score),
      el('span.sum', null, item.title),
      el('span.when', null, item.when),
      el('span.way', null, group.shared.filter(({ id }) => item.roles[id]).map(({ id }) => `${id}: ${item.roles[id]}`).join(', ')))))));
}

function caseCard(item) {
  const group = app.result.groups.find(({ cases }) => cases.includes(item));
  return el('article.card', null,
    head(item.score, item.title, item.when),
    el('p.story', null, item.story),
    item.now.text && el('p.money-now', null, el('strong', null, 'Где деньги: '), item.now.text),
    advice(item.ask),
    buttons('case', item.number),
    group && el('p.in-cases', null, 'Связано с другими делами: ', el('button.link', { type: 'button', onclick: () => select('group', group.number) }, group.title)),
    el('h3', null, 'Переводы по порядку'),
    el('ol.rows', null, item.rows.map(row => rowLine(row))));
}

function rowCard(row) {
  return el('article.card', null,
    head(row.risk.score, money(row.amount), `${row.id}, ${dayAndClock(row.time)}`),
    el('p.way', null, accountLink(row.from), ' → ', accountLink(row.to)),
    why(row.risk),
    buttons('row', row.id),
    inCases(row.cases),
    el('dl.details', null,
      detail('Канал', CHANNELS[row.channel] ?? row.channel),
      detail('Город', row.city),
      detail('Счёту отправителя', row.age === null ? 'нет данных' : plural(row.age, 'день', 'дня', 'дней'))));
}

function accountCard(account) {
  const rows = [...account.in, ...account.out].sort((a, b) => b.risk.score - a.risk.score || b.time - a.time);
  return el('article.card', null,
    head(account.risk.score, account.id, account.role),
    why(account.risk),
    account.victim && advice('Этот человек мог сам пострадать. Сначала позвоните ему, а не подозревайте.'),
    buttons('account', account.id),
    explainBox(account),
    inCases(account.cases),
    el('dl.details', null,
      detail('Получил', account.in.length ? `${money(total(account.in))}, ${transfers(account.in.length)}` : 'ничего'),
      detail('Отправил', account.out.length ? `${money(total(account.out))}, ${transfers(account.out.length)}` : 'ничего'),
      detail('С кем связан', plural(distinct([...account.in.map(row => ({ id: row.from })), ...account.out.map(row => ({ id: row.to }))], 'id'), 'счёт', 'счёта', 'счетов'))),
    el('h3', null, 'Его переводы'),
    el('ol.rows', null, rows.slice(0, 12).map(row => rowLine(row, account.id))),
    rows.length > 12 && el('p.hint', null, `Показаны 12 самых рискованных из ${number(rows.length)}.`));
}

const head = (score, title, note) => el('header', null, badge(score, true),
  el('div', null, el('h2', null, title), el('p', null, note), el('p.level', null, levelName(score))));

function why({ reasons }) {
  return [el('h3', null, 'Почему такая оценка'),
    el('ul.reasons', null, reasons.map(reason => el('li', null, reason.text, reason.weight ? el('span.weight', { title: 'Вес признака' }, `+${reason.weight}`) : null)))];
}

const advice = text => el('p.advice', null, el('strong', null, 'Что сделать: '), text, '.'.repeat(/[.!?]$/.test(text) ? 0 : 1));

function buttons(type, id) {
  const marked = isMarked(type, id);
  return el('div.actions', null,
    el('button', { type: 'button', class: marked ? 'marked' : 'main', 'aria-pressed': String(marked), onclick: () => toggleMark(type, id) }, marked ? 'Отмечено для проверки' : 'Отметить для проверки'),
    app.tab === 'graph' && type === 'account' && app.focus?.id !== id && el('button', { type: 'button', onclick: () => go('graph', { focus: { type, id } }) }, 'Поставить в центр'),
    (app.tab !== 'graph' || (type === 'group' && app.focus?.type !== 'group')) && el('button', { type: 'button', onclick: () => go('graph', { focus: type === 'row' ? graphTarget(id) : { type, id } }) }, 'Показать на графе'));
}

/** Для перевода показываем его дело, а если дела нет, то счёт отправителя. */
function graphTarget(id) {
  const row = find({ type: 'row', id });
  return row.cases.length ? { type: 'case', id: row.cases[0].number } : { type: 'account', id: row.from };
}

const inCases = cases => cases.length > 0 && el('p.in-cases', null, cases.length > 1 ? 'Входит в дела: ' : 'Входит в дело: ',
  cases.map((item, i) => [i > 0 && ', ', el('button.link', { type: 'button', onclick: () => select('case', item.number) }, item.title)]));

export const accountLink = id => el('button.link', { type: 'button', onclick: () => select('account', id) }, id);
const detail = (name, value) => el('div', null, el('dt', null, name), el('dd', null, value));

/** Строка перевода внутри карточки. Если смотрим на счёт, показываем, пришли деньги или ушли. */
function rowLine(row, seenFrom = null) {
  const way = seenFrom ? (row.from === seenFrom ? `ушли на ${row.to}` : `пришли с ${row.from}`) : `${row.from} → ${row.to}`;
  return el('li', null, el('button', { type: 'button', onclick: () => select('row', row.id) },
    badge(row.risk.score),
    el('span.sum', null, money(row.amount)),
    el('span.when', null, dayAndClock(row.time)),
    el('span.way', null, way, row.channel === 'atm' ? ', банкомат' : '')));
}

