// Что говорит пёс. Здесь только слова и числа из разбора: про окошко и рисунок этот файл не знает.
// Фраза это список кусков: { strong } главное, { wide } подробность, её видно только в большом окошке.
import { MINUTE, clock, duration, money, number, people, plural, transfers } from '../core/words.js';
import { distinct, total } from '../core/ledger.js';

export const bills = count => plural(count, 'счёт', 'счёта', 'счетов');

/** Минуты считаем по часам, которые видны на экране: с 11:52 до 12:41 прошло 49 минут. */
const minutes = (from, to) => plural(Math.max(1, Math.floor(to / MINUTE) - Math.floor(from / MINUTE)), 'минуту', 'минуты', 'минут');

const span = rows => duration(Math.max(MINUTE, rows.at(-1).time - rows[0].time));

/** Схемы, где деньги уже дошли. В окошке помещается две строки, поэтому рассказ короче, чем в карточке дела. */
const SHORT = {
  ring: ({ amount, rows }) => [{ strong: `${money(amount)} прошли по кругу` }, ` и через ${span(rows)} вернулись`, { wide: ' на тот же счёт' }, '.'],
  diamond: ({ amount, rows }) => [
    { strong: `${money(amount)} разделили на части` },
    `, а через ${span(rows)} собрали`,
    { wide: ' вместе. Так прячут, что это одни и те же деньги' }, '.',
  ],
  collector: ({ amount, rows, hub }) => {
    const out = total(rows.filter(row => row.from === hub));
    return [
      { strong: `${people(distinct(rows.filter(row => row.to === hub), 'from'))} прислали ${money(amount)}` },
      out ? `, и ${Math.round(out / amount * 100)}% уже ушло дальше.` : ' на один счёт.',
    ];
  },
  split: ({ amount, rows }) => {
    const receivers = distinct(rows, 'to');
    return [
      { strong: `${money(amount)} отправили кусками` },
      ' чуть ниже круглой суммы',
      { wide: receivers > 1 ? `, на ${bills(receivers)}` : ', и всё на один счёт' }, '.',
    ];
  },
  night: ({ amount, rows }) => [
    { strong: `В ${clock(rows[0].time)} ушли ${money(amount)}` },
    `: ${transfers(rows.length)} разным людям за ${span(rows)}.`,
  ],
  teleport: ({ rows, km }) => [
    { strong: `${rows[0].city}, а через ${span(rows)} ${rows[1].city}` },
    '. Один счёт в двух городах.',
    { wide: ` Между ними ${number(km)} км, так быстро не доехать.` },
  ],
};

/** Тревога. trail: след до этого места, next: когда ждать следующий шаг. */
export function alarmText({ item, trail, next }) {
  if (SHORT[item.kind]) return SHORT[item.kind](item);
  const first = trail[0], last = trail.at(-1), passed = trail.length - 1;
  if (!passed) {
    return [{ strong: `${first.from} отправил ${money(first.amount)}` }, '. Раньше он таких сумм не отправлял.',
      next && { wide: ` Если это обман, дальше их отправят около ${clock(next.time)}.` }].filter(Boolean);
  }
  if (last.channel === 'atm') {
    return [
      { strong: `${money(last.amount)} ушли через банкомат` },
      `. Весь путь занял ${minutes(first.time, last.time)}`,
      { wide: `, деньги прошли через ${bills(passed)}` }, '.',
    ];
  }
  if (passed === 1) {
    return [
      { strong: `Через ${minutes(first.time, last.time)} ${Math.round(last.amount / first.amount * 100)}% ушли дальше` },
      { wide: `, на счёт ${last.to}` }, '. Деньги не задержались.',
    ];
  }
  return [
    { strong: `${money(first.amount)} за ${minutes(first.time, last.time)}` },
    ` прошли через ${bills(passed)}`, { wide: ' и идут дальше' },
    '. Похоже на цепочку.',
  ];
}

/** Ответ на номер счёта: кто это и почему такая оценка. */
export function accountText(account) {
  if (account.shop) return [`Ему платят ${people(distinct(account.in, 'from'))}. Ничего странного.`];
  return [`${account.risk.reasons[0].text}.`];
}

/** Что пёс сейчас видит: «видит только файл …». Меняется вместе с настройками. */
export function eyesText({ file, watching, looking }) {
  if (!file) return 'ничего не видит';
  const list = [`файл ${file}`];
  if (watching) list.push('новые строки в нём');
  if (looking) list.push('одно окно, которое вы показали');
  return `видит ${list.length === 1 ? `только ${list[0]}` : `${list.slice(0, -1).join(', ')} и ${list.at(-1)}`}`;
}

const SECRET = /([A-Z]{2,}\d+|\d[\d\u00A0]*\u00A0₸)/;

/** Делим текст на обычное и личное (суммы и номера счетов), чтобы личное можно было засыпать снегом. */
export const splitSecrets = text => text.split(SECRET).filter(Boolean).map(part => ({ text: part, secret: SECRET.test(part) }));
