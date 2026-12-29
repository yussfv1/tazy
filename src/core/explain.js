// «Объясни этот счёт»: черновик простыми словами. Складываем его только из того, что пёс уже посчитал,
// и у каждого факта пишем номера операций, чтобы его можно было проверить. Выдумать здесь нечего.
import {
  age, day, dayAndClock, days, few, money, people, plural, times, toPeople, transfers, upperFirst,
} from './words.js';
import { askOwner } from './stories.js';
import { distinct, movesOf, total } from './ledger.js';

const MAX_IDS = 6, MAX_FACTS = 5;
const HACKED = new Set(['burst', 'card']); // картой или телефоном мог пользоваться кто-то чужой

/**
 * @returns {{ who: string, facts: [{ text, rows }], calm: [{ text, rows }], unknown: string, questions: string[] }}
 * rows: операции, на которых держится факт, name: как называть счета, если не по номеру, about: дело, с которого начать вопросы
 */
export function explainAccount(account, name = id => id, about = null) {
  const { risk, role } = account, facts = account.notes.slice(0, MAX_FACTS).map(note => fact(account.id, note, name));
  return {
    who: `Счёт ${name(account.id)}: ${role}. Риск ${risk.score} из 100, ${risk.level.name}.`
      + `${account.victim ? ' Этот человек мог сам пострадать.' : ''}`,
    facts: facts.length ? facts : [quietFact(account)],
    calm: calmFacts(account),
    unknown: facts.length ? 'По переводам не видно, знал ли владелец, откуда эти деньги и куда они идут дальше.' : '',
    questions: questionsFor(account, about),
  };
}

/** О чём спросить владельца. Если счёт могли взломать, начинаем с этого: тогда и остальное сделал не он. */
function questionsFor({ id, shop, notes }, about) {
  if (shop || !notes.length) return [];
  const main = notes.find(({ item }) => item === about) ?? notes.find(({ role }) => HACKED.has(role)) ?? notes[0];
  const next = notes.find(note => note.role !== main.role);
  const ask = ({ role, item }) => {
    const rows = ownRows(id, item);
    return QUESTIONS[role]({
      came: rows.filter(row => row.to === id), sent: rows.filter(row => row.from === id),
    });
  };
  return [...new Set([...ask(main), ...(next ? ask(next).slice(0, 1) : [])])];
}

/** Тот же черновик одним текстом: чтобы скопировать в письмо. */
export function explainText({ who, facts, calm, unknown, questions }) {
  const line = ({ text, rows }) => `– ${text}${rows.length ? ` (${idsOf(rows)})` : ''}`;
  return [
    'Черновик. Составлен по посчитанным признакам, проверьте перед отправкой.', '', who, ...facts.map(line),
    ...(calm.length ? ['', 'Что говорит в пользу владельца:', ...calm.map(line)] : []),
    ...(unknown ? ['', unknown] : []),
    ...(questions.length ? ['', 'Что спросить по телефону:', ...questions.map((text, i) => `${i + 1}. ${text}`)] : []),
    '', 'Оценка показывает, куда посмотреть, и не доказывает вину. Решение принимает человек.',
  ].join('\n').replaceAll('\u00A0', ' ');
}

/** С чего начать: первый вопрос владельцу счёта. Спокойного человека не беспокоим. */
export function adviceFor(account) {
  const [question] = explainAccount(account).questions;
  if (!question) return null;
  return `${account.victim ? 'Этот человек мог сам пострадать. Позвоните ему' : 'Позвоните владельцу'} и спросите: «${question}»`;
}

/** Что сделать с переводом: совет его дела, а если дела нет, то спросить владельца. */
export function adviceForRow(row) {
  if (row.cases.length) return row.cases[0].ask;
  if (row.risk.alibi === 'purchase')
    return `Похоже на покупку. Если сумма смущает, спросите владельца ${row.from}, что он купил`;
  return row.risk.score >= 40 ? askOwner(row) : null;
}

export const idsOf = rows => few(rows.map(row => row.id), MAX_IDS);

/** Роли у счёта нет. Но на него могли платить картой, которой пользовались чужие: об этом надо сказать. */
function quietFact({ id, cases }) {
  const rows = [...new Set(cases.flatMap(item => ownRows(id, item)))].sort((a, b) => a.time - b.time);
  return rows.length
    ? { text: 'Сюда пришёл платёж из подозрительной схемы. Сам этот счёт ни в чём странном не замечен.', rows }
    : { text: 'В подозрительных схемах этот счёт не участвует.', rows };
}

const ownRows = (id, item) => item.rows.filter(row => row.from === id || row.to === id);

function fact(id, { say, item, rows = ownRows(id, item) }, name) {
  return { text: `${dayAndClock(rows[0].time)}. ${say(name)}.`, rows };
}

function calmFacts({ in: income, out, cases, age: days }) {
  const inCase = new Set(cases.flatMap(item => item.rows.map(row => row.id))), facts = [];
  const quiet = movesOf({ in: income, out }).filter(row => !inCase.has(row.id) && row.risk.score < 40);
  for (const [kind, text] of Object.entries(ALIBIS)) {
    const rows = quiet.filter(row => row.risk.alibi === kind);
    if (rows.length) facts.push({ text: text(rows), rows });
  }
  const usual = quiet.filter(row => !row.risk.alibi);
  if (usual.length)
    facts.push({ text: `${transfers(usual.length)} на ${money(total(usual))} выглядят обычно.`, rows: [] });
  if (days >= 365) facts.push({ text: `Счёт открыт давно: ${age(days)} назад.`, rows: [] });
  return facts;
}

const ALIBIS = {
  salary: rows => `Есть переводы, похожие на зарплату: ${rows.length}.`,
  gift: rows => `Есть переводы, похожие на сбор на подарок: ${rows.length}.`,
  purchase: rows => `Есть крупные покупки у обычного продавца: ${rows.length}.`,
};

// Вопросы спокойные и без обвинений: человек может оказаться пострадавшим.
// came: что пришло на счёт в этом деле, sent: что он отправил. Одного из них может и не быть
const sum = rows => money(total(rows)), when = row => dayAndClock(row.time);
const FROM_WHOM = ['Кто попросил вас это сделать?', 'Пользуется ли вашей картой или приложением кто-то ещё?'];
const amountOf = rows => (
  rows.length > 1 ? `${transfers(rows.length)}, вместе ${sum(rows)}` : `${sum(rows)} ${when(rows[0])}`);
const SENT = ({ sent }) => [`Кому и за что вы отправили ${amountOf(sent)}?`, ...FROM_WHOM];
const RECEIVED = own => (own.came.length ? [
  `Вам пришло ${amountOf(own.came)}. От кого и за что?`,
  ...(own.sent.some(row => row.time >= own.came[0].time) ? ['Почему деньги сразу ушли дальше и кому?'] : []),
  FROM_WHOM[1],
] : SENT(own));
const OWN_HANDS = row => [`Это вы отправили ${money(row.amount)} ${when(row)}?`];
const BIG = ({ sent: [row] }) => [
  ...OWN_HANDS(row), 'За что вы платили и знаете ли вы получателя лично?', 'Перед переводом вам кто-нибудь звонил?',
];
const PAID = ({ sent: [row] }) => [
  `За что вы отправили ${money(row.amount)} на счёт ${row.to}?`,
  'Где вы нашли этот номер счёта: в объявлении, в чате, вам его прислали?',
  'Получили ли вы то, за что заплатили?',
];

const DESK = ({ came, sent }) => [
  came.length
    ? `За что вам платили ${people(distinct(came, 'from'))}?`
    : `За что вы платили ${toPeople(distinct(sent, 'to'))}?`,
  'С кем вы договорились, что один принимает деньги, а другой отправляет?', FROM_WHOM[1],
  ];

const QUESTIONS = {
  start: ({ sent: [row] }) => [
    ...OWN_HANDS(row),
    'Перед переводом вам кто-нибудь звонил, например «из банка» или «из полиции»?',
    'Что вам обещали за перевод или чем пугали?',
  ],
  giver: ({ sent }) => [
    `Вы сами отправили ${sum(sent)} ${day(sent[0].time)}?`,
    'Кто дал вам номера этих счетов? Вам звонили, например «из банка» или «из полиции»?',
    'Что вам обещали за перевод или чем пугали?',
  ],
  spike: BIG,
  odd: BIG,
  transit: RECEIVED,
  end: own => (own.came[0].channel === 'atm' ? [
    `${money(own.came[0].amount)} прошли через банкомат ${when(own.came[0])}. Это вы их сняли?`,
    'Кому вы отдали эти деньги и кто вас об этом попросил?', FROM_WHOM[1],
  ] : RECEIVED(own)),
  receiver: RECEIVED,
  collector: ({ came, sent }) => [
    `${upperFirst(days(came[0].time, came.at(-1).time))} вам прислали деньги ${people(distinct(came, 'from'))}. За что они платили?`,
    ...(sent.length ? ['Почему деньги сразу ушли дальше и кому?'] : []), FROM_WHOM[1],
  ],
  payer: PAID,
  lured: PAID,
  tested: ({ sent }) => [
    sent.length > 1
      ? `Это вы ${times(sent.length)} заплатили ${days(sent[0].time, sent.at(-1).time)}, вместе ${sum(sent)}?`
      : `Это вы заплатили ${sum(sent)} ${when(sent[0])}?`,
    'Карта сейчас у вас?',
    'Говорили ли вы кому-нибудь номер карты или код из СМС?',
  ],
  doubled: ({ sent }) => [
    'Кто у вас проводит платежи?',
    sent.length > 1
      ? `За что вы ${times(sent.length)} платили счёту ${sent[0].to}?`
      : `За что вы заплатили ${sum(sent)} счёту ${sent[0].to}?`,
    'Сходятся ли эти суммы с вашими чеками?',
  ],
  double: RECEIVED,
  swap: RECEIVED,
  desk: DESK,
  pot: DESK,
  client: own => (own.sent.length ? SENT : RECEIVED)(own),
  player: SENT,
  guide: RECEIVED,
  ring: ({ sent: [row] }) => [
    `Кому и за что вы отправили ${money(row.amount)} ${when(row)}?`,
    'Знаете ли вы, что эти деньги прошли по кругу и вернулись?',
    FROM_WHOM[0],
  ],
  bait: ({ came, sent }) => (!came.length ? [
    `За что вы отправили деньги ${toPeople(distinct(sent, 'to'))}?`, ...FROM_WHOM,
  ] : [
    `Вам прислали деньги ${people(distinct(came, 'from'))}. За что они платили?`,
    'Что вы им обещали?', FROM_WHOM[1],
  ]),
  pyramid: ({ came }) => [
    `Вам прислали ${sum(came)}. За что платили эти люди?`,
    'Откуда деньги, которые вы потом отправляли этим людям?', FROM_WHOM[1],
  ],
  pack: ({ sent }) => [
    `Кому и за что вы отправили ${sum(sent)}?`, 'Знаете ли вы людей, которые платили туда же в это же время?',
    ...FROM_WHOM,
  ],
  splitter: own => (own.sent.length > 1
    ? [`Почему ${sum(own.sent)} отправили частями, а не одним переводом?`, FROM_WHOM[0]]
    : SENT(own)),
  target: RECEIVED,
  burst: ({ sent }) => [
    `Ночью ${day(sent[0].time)} с вашего счёта ушло ${sum(sent)}. Это были вы?`, 'Карта и телефон сейчас у вас?',
    'Говорили ли вы кому-нибудь код из СМС?',
  ],
  card: ({ sent }) => [
    `Карта сейчас у вас? Где вы были ${day(sent[0].time)}?`, 'Говорили ли вы кому-нибудь номер карты или код из СМС?',
  ],
};
