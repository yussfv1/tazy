// Карточка справа: всё про одно дело, одну группу, один перевод или один счёт.
import { adviceFor, adviceForRow } from '../core/explain.js';
import { distinct, total } from '../core/ledger.js';
import { ALIBI_LIMIT, VICTIM_LIMIT } from '../core/nose.js';
import { age, channelName, dayAndClock, money, number, plural, transfers } from '../core/words.js';
import { openAccountReport } from '../report/open.js';
import { app, dive, find, go, goBack, isMarked, toggleMark } from './app.js';
import { badge, levelName } from './score.js';
import { explainBox } from './explain-box.js';
import { boughtBy } from '../crypto/words.js';
import { walletCard, walletLines } from './wallet-card.js';
import { el } from './dom.js';

const MAX_ROWS = 12;

export function card(selected) {
  const item = selected && app.result && find(selected);
  if (!item) return null;
  if (selected.type === 'wallet') return walletCard(item, { back: backButton(), advice, buttons, link });
  return { case: caseCard, group: groupCard, row: rowCard, account: accountCard }[selected.type](item);
}

function groupCard(group) {
  const roles = item => group.shared.filter(({ id }) => item.roles[id]).map(({ id }) => `${id}: ${item.roles[id]}`).join(', ');
  return el('article.card', { tabindex: -1 },
    head(group.score, group.title, group.when),
    el('p.story', null, group.story),
    advice(group.ask),
    buttons('group', group.number),
    el('h3', null, 'Дела по порядку'),
    el('ol.rows', null, group.cases.map(item => el('li', null,
      el('button', { type: 'button', onclick: () => dive('case', item.number) },
        badge(item.score), el('span.sum', null, item.title), el('span.when', null, item.when), el('span.way', null, roles(item)))))));
}

function caseCard(item) {
  const group = app.result.groups.find(({ cases }) => cases.includes(item)), { top } = item;
  return el('article.card', { tabindex: -1 },
    head(item.score, item.title, item.when),
    el('p.story', null, item.story),
    item.now.text && el('p', null, el('strong', null, 'Где деньги: '), item.now.text),
    walletLines(item.rows, link),
    advice(item.ask),
    buttons('case', item.number),
    group && el('p.in-cases', null, 'Связано с другими делами: ', link('group', group.number, group.title)),
    el('h3', null, 'Почему такая оценка'),
    item.rows.length > 1 && el('p.hint', null, 'По самому подозрительному переводу, ', link('row', top.id, top.id)),
    reasons(top.risk),
    el('h3', null, 'Переводы по порядку'),
    el('ol.rows', null, item.rows.map(row => rowLine(row))));
}

function rowCard(row) {
  return el('article.card', { tabindex: -1 },
    head(row.risk.score, money(row.amount), `${row.id}, ${dayAndClock(row.time)}`),
    el('p.way', null, accountLink(row.from), ' → ', accountLink(row.to)),
    walletLines([row], link),
    advice(adviceForRow(row)),
    buttons('row', row.id),
    el('h3', null, 'Почему такая оценка'),
    reasons(row.risk, row.risk.alibi && `Странности есть, но им нашлось обычное объяснение, поэтому оценка не выше ${ALIBI_LIMIT}.`),
    inCases(row.cases),
    el('dl.details', null,
      detail('Канал', channelName(row.channel)),
      detail('Город', row.city),
      detail('Возраст счёта отправителя', row.age === null ? 'нет данных' : age(row.age))));
}

function accountCard(account) {
  const { risk } = account, rows = [...account.in, ...account.out].sort((a, b) => b.risk.score - a.risk.score || b.time - a.time);
  const partners = new Set([...account.in.map(row => row.from), ...account.out.map(row => row.to)]);
  return el('article.card', { tabindex: -1 },
    head(risk.score, account.id, [account.role, account.age !== null && `счёту ${age(account.age)}`].filter(Boolean).join(', ')),
    walletLines(account.in, link, boughtBy),
    advice(adviceFor(account)),
    buttons('account', account.id),
    el('h3', null, 'Почему такая оценка'),
    reasons(risk, account.notes.length > 0 && risk.score === VICTIM_LIMIT && limitNote(account)),
    explainBox(account),
    inCases(account.cases),
    el('dl.details', null,
      detail('Получил', account.in.length ? `${money(total(account.in))}, ${transfers(account.in.length)}` : 'ничего'),
      detail('Отправил', account.out.length ? `${money(total(account.out))}, ${transfers(account.out.length)}` : 'ничего'),
      detail('С кем связан', plural(partners.size, 'счёт', 'счёта', 'счетов'))),
    el('h3', null, 'Его переводы'),
    el('ol.rows', null, rows.slice(0, MAX_ROWS).map(row => rowLine(row, account.id))),
    rows.length > MAX_ROWS && el('p.hint', null, `Показаны ${MAX_ROWS} самых рискованных из ${number(rows.length)}.`));
}

const limitNote = ({ victim }) => `Выше ${VICTIM_LIMIT} не ставим: ${victim ? 'этот человек мог сам пострадать' : 'он только получил деньги'}.`;

const backButton = () => app.path.length > 0 && el('button.link.card-back', { type: 'button', onclick: goBack }, `← ${nameOf(app.path.at(-1))}`);

const head = (score, title, note) => [
  backButton(),
  el('header', null, badge(score, true),
    el('div', null, el('h2', null, title), el('p', null, note), el('p.level', null, levelName(score)))),
];

function nameOf(target) {
  const item = find(target);
  return { case: () => item.name, group: () => item.title, row: () => `Перевод ${item.id}`, account: () => `Счёт ${item.id}`, wallet: () => `Кошелёк ${item.id}` }[target.type]();
}

/** Причины с весами. note объясняет, почему оценка не равна тому, что дают веса. */
function reasons(risk, note) {
  const counted = risk.reasons.filter(reason => reason.weight).length;
  return [
    el('ul.reasons', null, risk.reasons.map(reason => el('li', null, reason.text,
      reason.weight ? el('span.weight', { title: 'Вес признака' }, `+${reason.weight}`) : null))),
    (note || counted > 1) && el('p.hint', null, note || 'Веса не складываются напрямую: каждый следующий добавляет только часть того, что осталось до ста.'),
  ];
}

const advice = text => text && el('p.advice', null, el('strong', null, 'Что сделать: '), text, /[.!?»]$/.test(text) ? '' : '.');

function buttons(type, id) {
  const marked = isMarked(type, id), onGraph = app.tab === 'graph', here = app.focus?.type === type && app.focus.id === id;
  const show = title => el('button', { type: 'button', onclick: () => go('graph', { focus: graphTarget(type, id), selected: { type, id } }) }, title);
  return el('div.actions', null,
    el('button', { type: 'button', class: marked ? 'marked' : 'main', 'aria-pressed': String(marked), onclick: () => toggleMark(type, id) },
      marked ? 'Отмечено для проверки' : 'Отметить для проверки'),
    !onGraph && show('Показать на графе'),
    onGraph && !here && type === 'account' && show('Показать его связи'),
    onGraph && !here && type === 'group' && show('Показать всю группу'),
    onGraph && !here && type === 'wallet' && show('Показать всё, что сюда ведёт'),
    type === 'account' && el('button', { type: 'button', onclick: () => openAccountReport(id), title: 'Лист для печати: связи, причины, вопросы владельцу и все переводы' }, 'Отчёт по счёту'));
}

/** Для перевода показываем его дело, а если дела нет, то счёт отправителя. */
export function graphTarget(type, id) {
  if (type !== 'row') return { type, id };
  const row = find({ type, id });
  return row.cases.length ? { type: 'case', id: row.cases[0].number } : { type: 'account', id: row.from };
}

const inCases = cases => cases.length > 0 && el('p.in-cases', null, cases.length > 1 ? 'Входит в дела: ' : 'Входит в дело: ',
  cases.map((item, i) => [i > 0 && '; ', link('case', item.number, item.name)]));

const link = (type, id, title) => el('button.link', { type: 'button', onclick: () => dive(type, id) }, title);
const accountLink = id => link('account', id, id);
const detail = (name, value) => el('div', null, el('dt', null, name), el('dd', null, value));

/** Строка перевода внутри карточки. Если смотрим на счёт, показываем, пришли деньги или ушли. */
function rowLine(row, seenFrom = null) {
  const way = seenFrom ? (row.from === seenFrom ? `ушли на ${row.to}` : `пришли с ${row.from}`) : `${row.from} → ${row.to}`;
  return el('li', null, el('button', { type: 'button', onclick: () => dive('row', row.id) },
    badge(row.risk.score),
    el('span.sum', null, money(row.amount)),
    el('span.when', null, dayAndClock(row.time)),
    el('span.way', null, way, row.channel === 'atm' ? ', банкомат' : '')));
}
