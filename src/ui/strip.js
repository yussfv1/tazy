// Объяснение под графом в три столбца: почему такая оценка, где деньги и что сделать.
import { adviceFor, adviceForRow } from '../core/explain.js';
import { movesOf, total } from '../core/ledger.js';
import { ALIBI_LIMIT, NOSE, VICTIM_LIMIT } from '../core/nose.js';
import { after, age, channelName, dayAndClock, money, number, plural, took, transfers } from '../core/words.js';
import { aboutWallet, boughtBy, trace } from '../crypto/words.js';
import { openAccountReport } from '../report/open.js';
import { go, open, select, walletsOf } from './app.js';
import { app, find } from './state.js';
import { el } from './dom.js';
import { icon } from './icons.js';
import { goTo, onGraph, withLinks } from './links.js';
import { isMarked, toggleMark } from './marks.js';
import { purse } from './purse.js';
import { HONEST, badge } from './score.js';

const MOST = 4; // длинный список в столбце обрываем: целиком он есть в таблице ниже

export function strip() {
  const { selected, focus } = app, target = selected ?? focus, item = find(target);
  return el('section.strip', { 'data-tour': 'strip', 'aria-label': 'Объяснение' },
    selected && el('header', null,
      selected.type === 'wallet' ? purse() : badge(item.risk.score),
      el('h2', null, item.id),
      el('span.hint', null, aboutSelected(selected.type, item)),
      el('button.quiet',
        { type: 'button', onclick: () => select(null) },
        icon('back'),
        focus.type === 'account' ? `Счёт ${focus.id}` : focus.type === 'case' ? 'Всё дело' : 'Весь граф')),
    el('div.columns', null,
      STRIPS[target.type](item).map(([title, name, ...body]) => el('section',
        { 'data-tour': name },
        el('h3', null, title),
        body))));
}

const aboutSelected = (type, item) =>
  ({ account: () => roleAndAge(item), row: () => dayAndClock(item.time), wallet: () => 'кошелёк' })[type]();
export const roleAndAge = account => [account.role, account.age !== null && `счёту ${age(account.age)}`]
  .filter(Boolean)
  .join(', ');

const STRIPS = {
  case: item => {
    const group = app.result.groups.find(({ cases }) => cases.includes(item)), { top } = item;
    return [
      [
        `Почему ${item.score}`, 'why', reasons(top.risk),
        el('p.hint', null,
          item.rows.length > 1
            && ['Это оценка самого опасного перевода, ', el('span.keep', null, onGraph('row', top.id), '.'), ' '],
          how()),
      ],
      moneyNow(item),
      ['Что сделать', 'todo', el('p', null, withLinks(sentence(item.ask), item.accounts)), actions('case', item.number),
        group && el('p.hint', null, 'Связано с другими: ', goTo('group', group.number, group.title))],
    ];
  },
  group: group => [
    [
      'Чем связаны', 'why',
      el('ul.reasons', null,
        group.shared.slice(0, MOST).map(({ id }) => el('li', null, onGraph('account', id),
          `: ${[...new Set(group.cases.map(item => item.roles[id]).filter(Boolean))].join(', ')}`))),
    ],
    [
      'Дела', 'money',
      el('ul.links', null,
        group.cases.slice(0, MOST).map(item => el('li', null, badge(item.score),
          goTo('case', item.number, item.name)))),
      more(group.cases),
    ],
    ['Что сделать', 'todo', el('p', null, sentence(group.ask)), actions('group', group.number)],
  ],
  account: account => {
    const { risk } = account;
    const advice = adviceFor(account);
    const here = app.focus.type === 'account' && app.focus.id === account.id;
    const partners = new Set(movesOf(account).flatMap(row => [row.from, row.to]).filter(id => id !== account.id));
    return [
      [
        `Почему ${risk.score}`, 'why', reasons(risk),
        account.notes.length > 0
          && risk.score === VICTIM_LIMIT
          && el('p.hint', null,
            `Выше ${VICTIM_LIMIT} не ставим: ${account.victim ? 'этот человек мог сам пострадать' : 'он только получил деньги'}.`),
        el('p.hint', null, how()),
      ],
      [
        'Деньги', 'money',
        el('dl.sums', null, sum('Получил', account.in),
          sum('Отправил', account.out),
          el('div', null, el('dt', null, 'Связи'), el('dd', null, plural(partners.size, 'счёт', 'счёта', 'счетов')))),
        purses(account.in, links => ({ bought: boughtBy(links) })),
      ],
      ['Что сделать', 'todo', el('p', null, advice ? withLinks(sentence(advice), [], String) : 'Ничего: счёт выглядит обычно.'), actions(
        'account',
        account.id,
        !here && el('button', { type: 'button', onclick: () => open('account', account.id) }, 'Его связи'),
        el('button', { type: 'button', onclick: () => openAccountReport(account.id) }, 'Отчёт по счёту'))],
    ];
  },
  row: row => {
    const other = row.cases.filter(({ number: id }) => !(app.focus.type === 'case' && app.focus.id === id));
    const advice = adviceForRow(row);
    return [
      [`Почему ${row.risk.score}`, 'why', reasons(row.risk),
        row.risk.alibi && el('p.hint', null, `Нашлось обычное объяснение, поэтому не выше ${ALIBI_LIMIT}.`),
        row.risk.placeOnly
          && el('p.hint', null, `Одного города для высокого риска мало, поэтому не выше ${NOSE.teleport.limit}.`),
        el('p.hint', null, how())],
      ['Перевод', 'money', el('p.big', null, money(row.amount)),
        el('p', null, onGraph('account', row.from), ' → ', onGraph('account', row.to)),
        el('p.hint', null,
          [channelName(row.channel), row.city, row.age !== null && `счёту отправителя ${age(row.age)}`]
            .filter(Boolean)
            .join(', ')),
        purses([row])],
      ['Что сделать', 'todo',
        el('p', null, advice ? withLinks(sentence(advice), [row.from, row.to]) : 'Ничего: перевод выглядит обычно.'),
        actions('row', row.id),
        other.length > 0 && el('p.hint', null, 'Есть и в другом деле: ', goTo('case', other[0].number, other[0].name))],
    ];
  },
  wallet: wallet => {
    const { luck, ask } = aboutWallet(wallet);
    return [
      [
        'Что совпало', 'why',
        el('ul.links', null,
          wallet.links.slice(0, MOST).map(({ row, coin, delay }) => el('li', null,
            onGraph('row', row.id, money(row.amount)),
            ` → ${money(coin.amount)}, ${after(delay)}`))),
        more(wallet.links),
      ],
      ['Не случайно ли', 'money', el('p', null, luck)],
      ['Что сделать', 'todo', el('p', null, sentence(ask)), actions('wallet', wallet.id)],
    ];
  },
};

/** Где деньги сейчас. У телепорта вместо этого два города. */
function moneyNow(item) {
  const { now, rows, kind, accounts, edge: [first, next] = [] } = item;
  const last = rows.at(-1);
  const wallets = purses(rows, () => ({ stays: now.left > 0 }));
  if (now.note)
    return [
      'Где деньги', 'money', now.sum && el('p.big', null, money(now.sum)),
      el('p', null, withLinks(`${now.note}.`, accounts)), wallets,
    ];
  if (kind === 'teleport')
    return [
      'Два города', 'money', el('p.big', null, `${number(item.km)} км`),
      el('p', null, `${first.city} и через ${took(first.time, next.time)} ${next.city}.`),
    ];
  return ['Где деньги', 'money', el('p', null, 'По файлу не видно.'), wallets];
}

const reasons = risk => el('ul.reasons', null, risk.reasons.map(({ text }) => el('li', null, text)));
const how = () => el('button.link',
  {
    type: 'button',
    onclick: () => go('rules', {
      path: [...app.path, { tab: app.tab, list: app.list, focus: app.focus, selected: app.selected, inside: true }],
    }),
  },
  'Как посчитано');
const more = list => list.length > MOST && el('p.hint', null, `и ещё ${list.length - MOST}`);
const sum = (name, rows) => el('div', null, el('dt', null, name),
  el('dd', null, rows.length ? [el('b', null, money(total(rows))), ` ${transfers(rows.length)}`] : 'ничего'));
const sentence = text => (/[.!?»]$/.test(text) ? text : `${text}.`);

function actions(type, id, ...others) {
  const marked = isMarked(type, id);
  return [el('div.actions', null, el('button',
    {
      type: 'button', class: marked ? 'marked' : 'main', 'data-tour': 'mark', 'aria-pressed': String(marked),
      onclick: () => toggleMark(type, id),
    },
    marked && icon('tick'), marked ? 'Отмечено' : 'Отметить для проверки'), others), el('p.hint', null, HONEST)];
}

/** На какой кошелёк привели эти переводы. about: что про них сказать, см. trace */
const purses = (rows, about = () => ({})) => walletsOf(rows).slice(0, 2).map(({ wallet, links }) => {
  const [start, end] = trace(links, about(links));
  return el('p.to-wallet', null, start, goTo('wallet', wallet.id), end);
});
