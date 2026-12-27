// Что говорит пёс. Здесь только слова и числа из разбора: про окошко и рисунок этот файл не знает.
// Фраза это список кусков: { strong } главное, { wide } подробность, её видно только в большом окошке.
import { clock, money, number, people, percent, plural, share, took, transfers } from '../core/words.js';
import { repeated } from '../core/signs/copy.js';
import { distinct, total } from '../core/ledger.js';

export const bills = count => plural(count, 'счёт', 'счёта', 'счетов');

const span = rows => took(rows[0].time, rows.at(-1).time);

/** Схемы, где деньги уже дошли. В окошке помещается две строки, поэтому рассказ короче, чем в карточке дела. */
const SHORT = {
  ring: ({ amount, rows, hub, fee }) => (hub ? [
    { strong: `${people(rows.length / 2)} вернули ${money(amount)}` }, `, и каждый оставил себе ${percent(fee)}.`,
  ] : [
    { strong: `${money(amount)} прошли по кругу` }, ` и через ${span(rows)} вернулись`, { wide: ' на тот же счёт' },
    '.',
  ]),
  diamond: ({ amount, rows }) => [
    { strong: `${money(amount)} разделили на части` },
    `, а через ${span(rows)} собрали`,
    { wide: ' вместе. Так прячут, что это одни и те же деньги' }, '.',
  ],
  collector: ({ amount, rows, hub }) => {
    const out = total(rows.filter(row => row.from === hub));
    return [
      { strong: `${people(distinct(rows.filter(row => row.to === hub), 'from'))} прислали ${money(amount)}` },
      out ? `, и ${share(out, amount)} уже ушло дальше.` : ' на один счёт.',
    ];
  },
  bait: ({ amount, rows, hub, till = hub, given }) => {
    const back = rows.filter(row => row.to === till);
    return [
      `Счёт раздал ${money(total(given))}, а `,
      { strong: `${people(distinct(back, 'from'))} отправили ${money(amount)}` }, '.',
      { wide: ' Похоже на обман с «инвестициями».' },
    ];
  },
  pyramid: ({ amount, rows, hub }) => [
    { strong: `${people(distinct(rows.filter(row => row.to === hub), 'from'))} принесли ${money(amount)}` },
    ', а первым платят деньгами следующих', { wide: '. Похоже на пирамиду' }, '.',
  ],
  pack: ({ amount, rows }) => [
    { strong: `${bills(distinct(rows, 'from'))} отправили ${money(amount)}` },
    ' одним и тем же людям', { wide: `, и всё за ${span(rows)}. Похоже, ими управляет один человек` }, '.',
  ],
  path: ({ amount, walkers }) => [
    { strong: `${people(walkers.length)} прошли по одним и тем же счетам` }, `, вместе ${money(amount)}`,
    { wide: '. Похоже, их вёл один мошенник' }, '.',
  ],
  double: ({ amount, rows }) => [
    { strong: `${money(amount)} заплатили второй раз` },
    ', и всё на один счёт', { wide: '. Те же суммы перед этим ушли другим людям' }, '.',
  ],
  copy: ({ rows, way }) => [
    { strong: `${people(distinct(repeated(rows, way), 'from'))} заплатили под копирку` },
    way === 'probe' ? ': сначала мелочь, потом крупная сумма' : ': те же суммы, тем же получателям',
    { wide: way === 'prepay' ? ', и каждый раз всё больше' : '' }, '.',
  ],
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
  teleport: ({ edge, km }) => [
    { strong: `${edge[0].city}, а через ${span(edge)} ${edge[1].city}` },
    '. Один счёт в двух городах.',
    { wide: ` Между ними ${number(km)} км, так быстро не доехать.` },
  ],
};

/** Тревога. trail: след до этого места, next: когда ждать следующий шаг. */
export function alarmText({ item, trail, next }) {
  if (SHORT[item.kind]) return SHORT[item.kind](item);
  const first = trail[0], last = trail.at(-1), passed = trail.length - 1;
  if (!passed) {
    return [
      { strong: `${first.from} отправил ${money(first.amount)}` },
      `. ${item.odd ?? 'Это часть суммы, которую разделили по дороге.'}`,
      next && { wide: ` Если это обман, дальше их отправят около ${clock(next.time)}.` }].filter(Boolean);
  }
  if (last.channel === 'atm') {
    return [
      { strong: `${money(last.amount)} ушли через банкомат` },
      `. Весь путь занял ${span(trail)}`,
      { wide: `, деньги прошли через ${bills(passed)}` }, '.',
    ];
  }
  if (passed === 1) {
    return [
      { strong: `Через ${span(trail)} ${share(last.amount, first.amount)} ушло дальше` },
      { wide: `, на счёт ${last.to}` }, '. Деньги не задержались.',
    ];
  }
  return [
    { strong: `${money(first.amount)} за ${span(trail)}` },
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

const PRIVATE = /\d[\d\u00A0]*\u00A0₸|[\p{L}\d][\p{L}\d_-]*/gu;
// разбор файла → номера, которые состоят из нескольких слов, по кусочкам: «KZ75 125K ZT10»
const pieces = new WeakMap();

/** Это слово номер счёта или операции из открытого файла? */
export function isNumber(word, result) {
  if (!result || !/\d/.test(word)) return false;
  if (!pieces.has(result)) {
    const ids = [...result.accounts.keys(), ...result.rows.map(({ id }) => id)];
    pieces.set(result,
      new Set(ids.flatMap(id => [id, ...(id.match(PRIVATE) ?? []).filter(piece => piece.length > 3)])));
  }
  return pieces.get(result).has(word);
}

/**
 * Делим текст на обычное и личное (суммы и номера), чтобы личное можно было засыпать снегом. isId(слово):
 * это номер?
 */
export function splitSecrets(text, isId) {
  const parts = [];
  let done = 0;
  for (const { 0: found, index } of text.matchAll(PRIVATE)) {
    if (!found.endsWith('₸') && !isId(found)) continue;
    parts.push({ text: text.slice(done, index) }, { text: found, secret: true });
    done = index + found.length;
  }
  return [...parts, { text: text.slice(done) }].filter(part => part.text);
}
