// Вопрос нейросети про счёт и проверка её ответа. Само приложение никуда ничего не отправляет:
// человек копирует вопрос в свой чат и вставляет ответ обратно.
// В вопрос попадает только то, что пёс уже посчитал, а вместо номеров счетов и операций стоят метки: [С1], [П2].
import { explainAccount } from './explain.js';

const MAX_ROWS = 6; // столько операций называем у одного факта

const RULES = [
  'Пиши только о том, что есть в списке. Не добавляй своих сумм, имён, причин и советов.',
  'После каждого факта ставь метки переводов в квадратных скобках, как в списке: [П1]. Счета тоже называй метками: [С1].',
  'Никого не обвиняй и не предлагай блокировать счёт. Решение принимает человек.',
  'Не больше 120 слов, без заголовков и списков.',
];

/**
 * @returns {{ text: string, data: string, marks: Map }} data: только посчитанное, без правил,
 * marks: метка → { type: 'row' или 'account', id }
 */
export function askAbout(account) {
  const marks = new Map(), known = new Map();
  const mark = (type, id) => {
    const key = `${type} ${id}`;
    if (!known.has(key)) {
      const name = `${type === 'row' ? 'П' : 'С'}${[...marks.values()].filter(item => item.type === type).length + 1}`;
      known.set(key, name);
      marks.set(name, { type, id });
    }
    return `[${known.get(key)}]`;
  };
  mark('account', account.id); // хозяин счёта всегда [С1]
  // метки встают вместо номеров сразу, поэтому настоящих номеров в тексте не бывает
  const { who, facts, calm, unknown } = explainAccount(account, id => mark('account', id));
  const line = ({ text, rows }) =>
    `- ${text}${rows.slice(0, MAX_ROWS).map(row => ` ${mark('row', row.id)}`).join('')}`;
  const data = tidy([
    who, ...facts.map(line),
    ...(calm.length ? ['', 'В пользу владельца:', ...calm.map(line)] : []),
    ...(unknown ? ['', unknown] : []),
  ]);
  const text = tidy([
    'Помоги сотруднику банка разобраться в счёте. Ниже всё, что посчитала программа.',
    'Объясни простыми словами, что здесь странно, что говорит в пользу владельца и с чего начать проверку.', '',
    'Правила:', ...RULES.map(rule => `- ${rule}`), '', data,
  ]);
  return { text, data, marks };
}

const tidy = lines => lines.join('\n').replace(/[\u00A0\u202F]/g, ' ').trim();

// нейросеть может написать метку латиницей или с маленькой буквы
const LOOKALIKE = { C: 'С', c: 'С', с: 'С', P: 'П', п: 'П' };
// обвинения и решения за банк: этого пёс не говорит никогда
const BLAME = [
  '(?:винов(?:ен|на|ат|ны)|мошенни|преступн|обманщи|укра[лд]|блокир|заморо[зж]|арест)\\p{L}*',
  '(?<!\\p{L})вор(?:а|у|ом|ы|ов|ам|ами)?(?!\\p{L})',
].join('|');
const PIECES = new RegExp([
  '(?<mark>\\[[СCсcПPп]\\d+\\]|(?<![\\p{L}\\d])[СCсcПPп]\\d+(?![\\p{L}\\d]))', `(?<blame>\\p{L}*(?:${BLAME}))`,
  // похоже на номер счёта или операции
  '(?<alien>(?<![\\p{L}\\d])\\p{L}+[-_]?\\d+[\\p{L}\\d]*)',
  '(?<before>[₸$€₽]\\s*)?(?<number>\\d+(?:[\\s\\u00A0\\u202F]\\d{3})*(?:[.,:]\\d+)?)'
    + '(?<many>\\s*(?:(?:тыс|млн|миллион|млрд|миллиард)\\p{L}*\\.?|[кkмm](?!\\p{L})))?'
    + '(?<unit>\\s*(?:₸|тенге|(?:тг|kzt|кзт)(?!\\p{L})|%))?(?<foreign>\\s*(?:\\$|€|₽|usd|eur|rub|доллар|евро|руб)\\p{L}*)?',
].join('|'), 'giu');

/**
 * Сверить ответ с вопросом: каждая метка и каждое число должны быть в том, что посчитал пёс.
 * Верно ли число стоит на своём месте, программа не понимает, это решает человек.
 * @returns {{ parts: object[], wrong: string[], right: number }} parts: текст кусками, { text, type, id } ссылка,
 * { text, wrong: true } не сошлось
 */
export function checkAnswer(answer, { data, marks }) {
  const known = new Set(), told = data.toLowerCase();
  for (const { groups } of data.matchAll(PIECES))
    if (groups.number) known.add(plain(groups.number)).add(measured(groups));
  const text = answer.trim(), parts = [], wrong = new Set();
  let done = 0, right = 0;
  const put = (from, to, piece) => {
    if (from > done) parts.push({ text: text.slice(done, from) });
    parts.push(piece);
    done = to;
  };
  for (const { 0: found, index, groups } of text.matchAll(PIECES)) {
    const end = index + found.length;
    if (groups.mark) {
      // скобки вокруг метки в готовом тексте не нужны
      const name = found.replace(/[[\]]/g, ''), target = marks.get((LOOKALIKE[name[0]] ?? name[0]) + name.slice(1));
      if (target) right++; else wrong.add(name);
      put(index, end, target ? { text: target.id, ...target } : { text: name, wrong: true });
    } else if (
      groups.number
        ? !isAccount(text, index, end) && !isForeign(groups) && (known.has(measured(groups)) || isSmall(groups))
        : told.includes(found.toLowerCase()))
      {
      if (groups.number && !isSmall(groups)) right++; // «украли» можно повторить, если так сказано в самом вопросе
    } else {
      wrong.add(found);
      put(index, end, { text: found, wrong: true });
    }
  }
  if (done < text.length) parts.push({ text: text.slice(done) });
  return { parts, wrong: [...wrong], right };
}

/**
 * «на счёт 100 от клиента»: в вопросе у счетов только метки, значит, этот номер выдуман. «На счёт 100 000 ₸» это
 * сумма, а «со счёта 3 перевода» количество.
 */
const isAccount = (text, from, until) =>
  /(?<!\p{L})(?:сч[её]т(?:а|у|ом|е)?|карт(?:а|ы|у|е|ой))\s*[:—–-]?\s*(№\s*)?$/iu.test(text.slice(0, from)) && /^\d+$/.test(text.slice(from, until))
  && !/^\s*(раз|перевод|платеж|платёж|операц|человек|люд|мину|час|дн|день|сут|недел|месяц|год|лет|процент)/iu
    .test(text.slice(until));
/** В файле только тенге. */
const isForeign = ({ before = '', foreign }) => Boolean(foreign) || /[$€₽]/.test(before);

const plain = number => number.replace(/[\s\u00A0\u202F]/g, '').replace('.', ',');
/** Число вместе с тем, что оно меряет: 95% и 95 ₸ это разные факты. */
const measured = ({ number, many, before, unit = before ?? '' }) => (many
  ? `${plain(String(Math.round(Number(plain(number).replace(',', '.')) * thousands(many) * 100) / 100))}₸`
  : plain(number) + (unit.trim() && (unit.includes('%') ? '%' : '₸')));
/** «85 тыс.» это 85 000. */
const thousands = word => (/тыс|[кk]\s*$/i.test(word) ? 1e3 : /млн|миллион|[мm]\s*$/i.test(word) ? 1e6 : 1e9);
/** Число до десяти нейросеть могла посчитать сама: «два перевода». Всё остальное должно быть в вопросе. */
const isSmall = ({ number, many, unit, before }) => !many && !unit && !before && /^\d$|^10$/.test(plain(number));
