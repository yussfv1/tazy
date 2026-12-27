// Из чего состоят списки на экране «Риски»: что в строке и по каким словам её найдёт поиск.
import { rowParts } from '../core/search.js';
import { dayAndClock, money } from '../core/words.js';
import { app } from './app.js';

const caseParts = item => [item.name, item.when, item.story, ...item.accounts, ...item.rows.flatMap(row => [row.id, money(row.amount), dayAndClock(row.time)])];

export const LISTS = {
  case: {
    title: 'Дела', all: () => app.result.cases, id: item => item.number, score: item => item.score, parts: caseParts,
    line: item => [item.title, item.when, '', item.story],
  },
  group: {
    title: 'Группы', all: () => app.result.groups, id: group => group.number, score: group => group.score,
    parts: group => [group.title, group.when, group.story, ...group.cases.flatMap(caseParts)],
    line: group => [group.title, group.when, '', group.story],
  },
  row: {
    title: 'Переводы', all: () => app.result.rows, id: row => row.id, score: row => row.risk.score,
    parts: row => [...rowParts(row), row.risk.reasons[0].text],
    line: row => [money(row.amount), dayAndClock(row.time), `${row.from} → ${row.to}`, row.risk.reasons[0].text],
  },
  account: {
    title: 'Счета', all: () => [...app.result.accounts.values()], id: account => account.id, score: account => account.risk.score,
    parts: account => [account.id, account.role, ...account.risk.reasons.map(reason => reason.text)],
    line: account => [account.id, account.role, '', account.risk.reasons[0].text],
  },
};
