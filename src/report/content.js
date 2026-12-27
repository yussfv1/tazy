// Что попадёт в отчёт по отмеченному: только тексты и числа, без страницы. Поэтому всё это проверяют тесты.
// Оценки и причины берём готовыми из app.result, сами ничего не считаем.
import { adviceFor } from '../core/explain.js';
import { total } from '../core/ledger.js';
import { levelOf } from '../core/score.js';
import {
  MINUTE, after, age, channelName, clock, day, dayAndClock, fullPeriod, money, number, plural, year,
  transfers as countTransfers,
} from '../core/words.js';
import { walletsFrom } from '../crypto/match.js';
import { aboutWallet, trace } from '../crypto/words.js';
import { caseGraph, walletGraph } from '../graph/picture.js';

export const TOP = 10;
export const MAX_ROWS = 100; // длиннее печатать нет смысла, а страница начнёт тормозить
export const ENDING = 'Оценка показывает, куда посмотреть. Она не доказывает вину. Решение принимает человек.';

const countCases = count => plural(count, 'дело', 'дела', 'дел');
const sentence = text => (/[.!?]$/.test(text) ? text : `${text}.`);
const texts = risk => risk.reasons.map(reason => reason.text);
const byRisk = (a, b) => b.risk.score - a.risk.score;

/**
 * @param marked что человек отметил для проверки: «case:3», «group:1», «row:T000743», «account:ACC0162»,
 * «wallet:WAL0007»
 * @param crypto второй файл с кошельками, если его открыли
 * @param now когда собрали отчёт
 */
export function buildReport({ result, marked, file, crypto = null, now = new Date() }) {
  const { summary } = result, about = aboutFile(result, file, crypto, now), known = crypto?.wallets ?? [];
  const isMarked = (type, id) => marked.has(`${type}:${id}`);
  const groups = result.groups.filter(group => isMarked('group', group.number));
  const wallets = known.filter(wallet => isMarked('wallet', wallet.id));
  // вместе с группой или кошельком печатаем и все их дела
  const together = new Set([...groups, ...wallets].flatMap(item => item.cases));
  const cases = result.cases.filter(item => isMarked('case', item.number) || together.has(item));
  const rows = result.rows.filter(row => isMarked('row', row.id)).sort(byRisk);
  const accounts = [...result.accounts.values()].filter(account => isMarked('account', account.id)).sort(byRisk);
  const nothing = !cases.length && !rows.length && !accounts.length && !wallets.length;

  return {
    ...about,
    title: 'Отчёт о подозрительных переводах',
    pdfName: `Отчёт Тазы, ${file.replace(/\.csv$/i, '')}, ${about.date}`,
    facts: [
      fact(summary.count, 'перевод', 'перевода', 'переводов'),
      fact(summary.accounts, 'счёт', 'счёта', 'счетов'),
      { value: money(summary.amount), name: 'всего в файле' },
      fact(summary.cases, 'дело', 'дела', 'дел'),
      fact(summary.suspicious, 'подозрительный перевод', 'подозрительных перевода', 'подозрительных переводов'),
      // деньги цепочки считаем один раз, а не на каждом шаге
      cases.length > 0 && { value: money(total(cases)), name: 'в отмеченных делах' },
    ].filter(Boolean),
    scope: nothing ? aboutTop(result.cases.length) : aboutMarked(groups, wallets, cases, rows, accounts),
    groups: groups.map(describeGroup),
    wallets: wallets.map(wallet => describeWallet(result, wallet)),
    cases: (nothing ? result.cases.slice(0, TOP) : cases).map(item => describeCase(result, item,
      walletsFrom(known, item.rows))),
    transfers: rows.map(row => describeRow(row, texts(row.risk))),
    accounts: accounts.map(describeAccount),
  };
}

/** Начало любого отчёта: что за файл и когда собрали. */
export function aboutFile({ summary }, file, crypto, now) {
  const today = now.getTime() - now.getTimezoneOffset() * MINUTE; // часы компьютера, а не Гринвич
  const date = `${day(today)} ${year(today)}`;
  return {
    date,
    file: `Файл ${file}, переводы за ${fullPeriod(summary.from, summary.to)} года${crypto?.wallets ? `. Кошельки из ${crypto.example ? 'учебного файла' : 'файла'} ${crypto.file}` : ''}`,
    made: `Отчёт собран ${date} года в ${clock(today)}`,
  };
}

function aboutTop(count) {
  if (!count) return 'Подозрительных дел в файле не нашлось.';
  const shown = count > TOP
    ? `${number(TOP)} самых опасных дел из ${number(count)}`
    : `${countCases(count)}, больше пёс не нашёл`;
  return `Для проверки ничего не отмечено, поэтому здесь ${shown}.`;
}

function aboutMarked(groups, wallets, cases, rows, accounts) {
  const parts = [
    groups.length && plural(groups.length, 'группа', 'группы', 'групп'),
    wallets.length && plural(wallets.length, 'кошелёк', 'кошелька', 'кошельков'),
    cases.length && countCases(cases.length),
    rows.length && countTransfers(rows.length),
    accounts.length && plural(accounts.length, 'счёт', 'счёта', 'счетов'),
  ];
  return `Отмечено для проверки: ${parts.filter(Boolean).join(', ')}. Остальное в отчёт не вошло.`;
}

/** Дело одной строкой, для списков. */
export const inShort = item => ({ score: item.score, title: item.title, when: item.when, amount: money(item.amount) });

/** Чем связаны дела группы: кем был общий счёт в каждом из них. */
const describeGroup = group => ({
  score: group.score, title: group.title, when: group.when, story: group.story, ask: sentence(group.ask),
  cases: group.cases.map(item => ({
    ...inShort(item),
    link: group.shared.filter(({ id }) => item.roles[id]).map(({ id }) => `${id}: ${item.roles[id]}`).join(', '),
  })),
});

/** Куда деньги ушли из банка, готовыми предложениями. */
export const describeTrace = (found, about) => found.map(({ wallet, links }) => trace(links, about(links)).join(
  wallet.id));

function describeWallet(result, wallet) {
  const { title, when, story, luck, ask } = aboutWallet(wallet);
  return {
    title, when, story, luck, ask: sentence(ask),
    graph: walletGraph(result, wallet),
    cases: wallet.cases.length,
    rows: wallet.links.map(({ coin, row, delay }) => ({
      score: row.cases[0]?.score ?? row.risk.score, title: row.cases[0]?.title ?? 'Обычный перевод',
      id: row.id, when: dayAndClock(row.time), sent: money(row.amount), came: money(coin.amount), after: after(delay),
    })),
  };
}

function describeCase(result, item, wallets) {
  // оценка дела равна оценке самого подозрительного перевода в нём, поэтому объясняем её причинами этого перевода
  const { top } = item;
  const main = row => row.risk.reasons[0].text;
  const same = item.rows.every(row => main(row) === main(top)); // одну и ту же причину в каждой строке не повторяем
  const hidden = item.rows.length - MAX_ROWS;
  return {
    ...inShort(item),
    number: item.number, level: levelOf(item.score), story: item.story, now: item.now.text, ask: sentence(item.ask),
    traces: describeTrace(wallets, () => ({ stays: item.now.left > 0 })),
    // одну стрелку рисовать незачем
    graph: item.rows.length > 1 && hidden <= 0 ? caseGraph(result, item, false, wallets) : null,
    why: { id: top.id, reasons: texts(top.risk) },
    rows: item.rows.slice(0, MAX_ROWS).map(row => describeRow(row, same ? [] : [main(row)])),
    more: hidden > 0
      ? `Показаны первые ${countTransfers(MAX_ROWS)} из ${number(item.rows.length)}. Остальные есть в таблице tazy-prichiny.csv.`
      : null,
  };
}

export const describeRow = (row, reasons) => ({
  id: row.id, when: dayAndClock(row.time), from: row.from, to: row.to, amount: money(row.amount),
  place: [row.city, channelName(row.channel)].filter(Boolean).join(', '),
  score: row.risk.score, reasons,
});

export const roleAndAge = account => [account.role, account.age !== null && `счёту ${age(account.age)}`]
  .filter(Boolean)
  .join(', ');

const describeAccount = account => ({
  id: account.id, role: roleAndAge(account), score: account.risk.score, reasons: texts(account.risk),
  received: money(total(account.in)), sent: money(total(account.out)),
  advice: adviceFor(account),
});

/** Число отдельно, слово отдельно: { value: '27', name: 'дел' } */
export const fact = (count, one, few, many) => {
  const [name, ...digits] = plural(count, one, few, many).split('\u00A0').reverse();
  return { value: digits.reverse().join('\u00A0'), name };
};
