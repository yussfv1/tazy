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

/** @returns {{ text: string, marks: Map }} marks: метка → { type: 'row' или 'account', id } */
export function askAbout(account) {
  const { who, facts, calm, unknown } = explainAccount(account), marks = new Map(), known = new Map();
  const mark = (type, id) => {
    const key = `${type} ${id}`;
    if (!known.has(key)) {
      const name = `${type === 'row' ? 'П' : 'С'}${[...marks.values()].filter(item => item.type === type).length + 1}`;
      known.set(key, name);
      marks.set(name, { type, id });
    }
    return `[${known.get(key)}]`;
  };
  mark('account', account.id);
  const near = new Set(account.cases.flatMap(item => item.accounts));
  const hide = text => hideIds(text, [account.id, ...near], id => mark('account', id));
  const line = ({ text, rows }) =>
    `- ${hide(text)}${rows.slice(0, MAX_ROWS).map(row => ` ${mark('row', row.id)}`).join('')}`;
  const text = [
    'Помоги сотруднику банка разобраться в счёте. Ниже всё, что посчитала программа.',
    'Объясни простыми словами, что здесь странно, что говорит в пользу владельца и с чего начать проверку.', '',
    'Правила:', ...RULES.map(rule => `- ${rule}`), '',
    hide(who), ...facts.map(line),
    ...(calm.length ? ['', 'В пользу владельца:', ...calm.map(line)] : []),
    ...(unknown ? ['', unknown] : []),
  ].join('\n').replace(/[\u00A0\u202F]/g, ' ').trim();
  return { text, marks };
}

/** Номер из одной-двух цифр не меняем: его не отличить от обычного числа, и человека по нему не узнать. */
function hideIds(text, ids, toMark) {
  const list = [...new Set(ids)]
    .filter(id => /\p{L}|\d{5}/u.test(id) && text.includes(id))
    .sort((a, b) => b.length - a.length);
  if (!list.length) return text;
  const pattern = list.map(id => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return text.replace(new RegExp(`(?<![\\p{L}\\d])(${pattern})(?![\\p{L}\\d])`, 'gu'), toMark);
}

// нейросеть может написать метку латиницей или с маленькой буквы
const LOOKALIKE = { C: 'С', c: 'С', с: 'С', P: 'П', п: 'П' };
const BLAME = /(?:винов(?:ен|на|ат|ны)|мошенни|преступн|заблокир|арест)\p{L}*/giu;
const PIECES = new RegExp([
  '(?<mark>\\[[СCсcПPп]\\d+\\]|(?<![\\p{L}\\d])[СCсcПPп]\\d+(?![\\p{L}\\d]))', `(?<blame>${BLAME.source})`,
  '(?<number>\\d+(?:[\\s\\u00A0\\u202F]\\d{3})*(?:[.,:]\\d+)?)',
].join('|'), 'giu');

/**
 * Сверить ответ с вопросом: каждая метка и каждое число должны быть в том, что посчитал пёс.
 * @returns {{ parts: object[], wrong: string[], right: number }} parts: текст кусками, { text, type, id } ссылка,
 * { text, wrong: true } не сошлось
 */
export function checkAnswer(answer, { text: question, marks }) {
  const numbers = new Set([...question.matchAll(PIECES)].filter(({ groups }) => groups.number).map(([found]) => plain(
    found)));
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
    } else if (groups.blame || !isKnown(found, numbers)) {
      wrong.add(found);
      put(index, end, { text: found, wrong: true });
    } else if (plain(found).length > 1) right++;
  }
  if (done < text.length) parts.push({ text: text.slice(done) });
  return { parts, wrong: [...wrong], right };
}

const plain = number => number.replace(/[\s\u00A0\u202F]/g, '').replace('.', ',');
/** Число до десяти нейросеть могла посчитать сама: «два перевода». Всё остальное должно быть в вопросе. */
const isKnown = (found, numbers) => numbers.has(plain(found)) || /^\d$|^10$/.test(plain(found));
