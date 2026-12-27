// Что говорит пёс. Здесь только слова и числа из разбора: про окошко и рисунок этот файл не знает.
// Фраза это список кусков: { strong } главное, { wide } подробность, её видно только в большом окошке.
import {
  clock, dayAndClock, money, number, people, percent, plural, share, times, took, transfers,
} from '../core/words.js';
import { repeated } from '../core/signs/copy.js';
import { distinct, total } from '../core/ledger.js';

export const bills = count => plural(count, 'счёт', 'счёта', 'счетов');

const span = rows => took(rows[0].time, rows.at(-1).time);

/** Схемы, где деньги уже дошли. В окошке помещается две строки, поэтому рассказ короче, чем в карточке дела. */
const SHORT = {
  ring: ({ amount, rows, hub, fee, till, payer }) => (till ? [
    { strong: `${people(distinct(rows.filter(row => row.to === till), 'from'))} сложили ${money(amount)}` },
    `, а ${people(distinct(rows.filter(row => row.from === payer), 'to'))} получили деньги обратно`,
    { wide: ' с другого счёта. Похоже на подпольное казино' }, '.',
  ] : hub ? [
    { strong: `${people(rows.length / 2)} вернули ${money(total(rows.filter(row => row.to === hub)))}` },
    `, и каждый оставил себе ${percent(fee)}.`,
  ] : [
    { strong: `${money(amount)} прошли по кругу` },
    `, и через ${span(rows)} ${share(rows.at(-1).amount, rows[0].amount)} вернулось`, { wide: ' на тот же счёт' }, '.',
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
  pyramid: ({ amount, rows, hub, interest }) => [
    { strong: `${people(distinct(rows.filter(row => row.to === hub), 'from'))} принесли ${money(amount)}` },
    interest ? ', а им платят одинаковый процент' : ', а первым платят деньгами следующих',
    { wide: '. Похоже на пирамиду' }, '.',
  ],
  pack: ({ amount, rows }) => [
    { strong: `${bills(distinct(rows, 'from'))} отправили ${money(amount)}` },
    ' общим получателям', { wide: `, и всё за ${span(rows)}. Похоже, ими управляет один человек` }, '.',
  ],
  path: ({ amount, walkers }) => [
    { strong: `${people(walkers.length)} прошли по одним и тем же счетам` }, `, вместе ${money(amount)}`,
    { wide: '. Похоже, их вёл кто-то один' }, '.',
  ],
  double: ({ amount, rows }) => [
    { strong: `${money(amount)} заплатили второй раз` },
    ', и всё на один счёт', { wide: '. Те же суммы перед этим уже ушли другим' }, '.',
  ],
  swap: ({ amount, rows, hub }) => [
    { strong: `${people(distinct(rows.filter(row => row.to === hub), 'from'))} сменили получателя` },
    `, и ${money(amount)} пришли на один счёт`, { wide: '. Похоже, им прислали чужие реквизиты' }, '.',
  ],
  exchange: ({ amount, paid, fee }) => [
    { strong: 'Одному счёту платят, а другой отдаёт столько же' }, ` без ${percent(fee)}, и так ${times(paid.length)}`,
    { wide: `, вместе ${money(amount)}. Похоже на обменник` }, '.',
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
  fan: ({ amount, rows }) => [
    { strong: `${money(amount)} разошлись веером` },
    `: ${people(distinct(rows, 'to'))} за ${span(rows)}`, { wide: ', и всем впервые' }, '.',
  ],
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

/** Крупная сумма бывает и из нескольких переводов: тогда говорим про все, а не про последний. */
const MANY = {
  pieces: ({ amount, rows }) => [
    { strong: `${money(amount)} ушли по частям` }, `: ${transfers(rows.length)} одному человеку за ${span(rows)}.`,
  ],
  rush: ({ amount, rows, rush }) => [
    { strong: `${money(amount)} ушли подряд` },
    `: ${transfers(rows.length)} за ${span(rows)}`, { wide: `, и ${rush ? 'каждый' : 'это'} намного больше обычного` },
    '.',
  ],
};

/** Тревога. trail: след до этого места, next: когда ждать следующий шаг, late: это про старый перевод. */
export function alarmText({ item, row, trail, next, late }) {
  const text = aboutAlarm(item, trail, next);
  return late
    ? [...text, { wide: ` Перевод старый, ${dayAndClock(row.time)}, но странным он стал только сейчас.` }]
    : text;
}

function aboutAlarm(item, trail, next) {
  const say = SHORT[item.kind] ?? (item.pieces ? MANY.pieces : (item.rush || item.series) && MANY.rush);
  if (say) return say(item);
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
  if (account.shop && !account.risk.score) return [`Ему платят ${people(distinct(account.in, 'from'))}. Ничего странного.`];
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

// в черновике письма пробелы обычные, а в ответах неразрывные
const PRIVATE = /\d(?:[\d\u00A0]| (?=\d{3}(?!\d)))*[\u00A0 ]₸|[\p{L}\d][\p{L}\d_-]*/gu;
const MAX_PIECES = 20; // из скольких слов бывает номер: «KZ75 125K ZT10 0000 0162», а в IBAN всего 20 знаков
// разбор файла → номера целиком и кусочки тех, что состоят из нескольких слов
const known = new WeakMap();

/** Это слово номер счёта или операции из открытого файла? */
export function isNumber(word, result) {
  if (!result) return false;
  if (!known.has(result)) {
    const ids = new Set([...result.accounts.keys(), ...result.rows.map(({ id }) => id)]);
    const pieces = new Set([...ids].flatMap(id => (id.match(PRIVATE) ?? []).filter(piece => piece.length > 3)));
    known.set(result, { ids, pieces });
  }
  const { ids, pieces } = known.get(result);
  // счёт могут звать «И»: одну букву без цифр не прячем, иначе пропадут обычные слова
  return (ids.has(word) && (word.length > 1 || /\d/.test(word))) || (/\d/.test(word) && pieces.has(word));
}

/**
 * Делим текст на обычное и личное (суммы и номера), чтобы личное можно было засыпать снегом. isId(слово):
 * это номер? Номер бывает из нескольких слов, поэтому сначала примеряем самый длинный кусок.
 */
export function splitSecrets(text, isId) {
  const words = [...text.matchAll(PRIVATE)].map(({ 0: found, index }) => ({ found, index, end: index + found.length }));
  const parts = [];
  let done = 0;
  for (let i = 0; i < words.length; i++) {
    const { found, index } = words[i];
    let last = Math.min(words.length, i + MAX_PIECES) - 1, whole = null;
    while (last >= i && !(whole = withEdges(text, index, words[last].end).find(edge => isId(text.slice(...edge)))))
      last--;
    if (!whole && !found.endsWith('₸')) continue;
    last = Math.max(last, i);
    const [from, until] = whole ?? [index, words[last].end];
    parts.push({ text: text.slice(done, from) }, { text: text.slice(from, until), secret: true });
    done = until;
    i = last;
  }
  return [...parts, { text: text.slice(done) }].filter(part => part.text);
}

/** Кусок текста сам по себе и вместе со скобками по краям: номер бывает и таким, «KZ 12 (78)». */
function withEdges(text, from, until) {
  const mark = at => /[^\p{L}\d\s]/u.test(text[at] ?? ' '), before = mark(from - 1), after = mark(until);
  return [
    before && after && [from - 1, until + 1], after && [from, until + 1], before && [from - 1, until], [from, until],
  ].filter(Boolean);
}
