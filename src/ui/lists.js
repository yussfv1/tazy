// Из чего состоят списки слева: что написано в строке и по каким словам её найдёт поиск.
import { nameOf } from '../core/signs/index.js';
import { dayAndClock, money, plural, shortDay } from '../core/words.js';
import { walletsOf } from './app.js';
import { app } from './state.js';

const caseParts = item => [
  item.name, nameOf(item.kind), item.when, item.story, ...item.accounts,
  ...walletsOf(item.rows).map(({ wallet }) => wallet.id),
  ...item.rows.flatMap(row => [row.id, money(row.amount), dayAndClock(row.time)]),
];

/** line: [что крупно, что мелко под ним, что справа] */
export const LISTS = {
  case: {
    title: 'Дела', all: () => app.result.cases, id: item => item.number, score: item => item.score, parts: caseParts,
    line: item => [
      nameOf(item.kind), [money(item.amount), item.title.split(': ')[1]].filter(Boolean).join(', '),
      shortDay(item.start),
    ],
  },
  group: {
    title: 'Группы', all: () => app.result.groups, id: group => group.number, score: group => group.score,
    parts: group => [group.title, group.when, group.story, ...group.cases.flatMap(caseParts)],
    line: group => [
      group.shared[0].id, `${plural(group.cases.length, 'дело', 'дела', 'дел')}, ${money(group.amount)}`, '',
    ],
  },
  // Кошельки из второго файла. Оценки у них нет: они только продолжают след
  wallet: {
    title: 'Кошельки', all: () => app.crypto?.wallets ?? [], id: wallet => wallet.id, score: null,
    parts: wallet => [
      wallet.id,
      ...wallet.links.flatMap(({ row, coin }) => [row.id, row.from, row.to, money(row.amount), money(coin.amount)]),
      ...wallet.cases.flatMap(caseParts),
    ],
    line: ({ id, amount, cases, links }) => [
      id, `${money(amount)}, ${cases.length ? plural(cases.length, 'дело', 'дела', 'дел') : 'обычные покупки'}`,
      shortDay(links[0].coin.time),
    ],
  },
  account: {
    title: 'Счета', all: () => [...app.result.accounts.values()], id: account => account.id,
    score: account => account.risk.score,
    parts: account => [account.id, account.role, ...account.risk.reasons.map(reason => reason.text)],
    line: account => [account.id, account.role, ''],
  },
};
