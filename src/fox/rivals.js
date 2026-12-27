// С кем сравниваем пса: простые правила из условия кейса и обычное машинное обучение, лес изоляции.
// Нужны только для проверки «а не хватило бы чего-то попроще?». На оценки в приложении не влияют.
import { HOUR, MINUTE } from '../core/words.js';
import { between, buildLedger, distinct, hour, total, usualAmount } from '../core/ledger.js';
import { SUSPICIOUS } from '../core/score.js';
import { randomFrom } from './town.js';

/** Шесть примеров из условия, каждый одной проверкой. row: перевод, from и to: его счета, usual: обычная сумма отправителя. */
const RULES = [
  ({ row, usual }) => usual && row.amount >= 50_000 && row.amount >= usual * 5,                       // сумма сильно выше обычной
  ({ row, from }) => isNight(row) || between(from.out, row.time - 10 * MINUTE, row.time + 10 * MINUTE).length > 2, // ночь или серия
  ({ row }) => row.age !== null && row.age < 30 && row.amount >= 100_000,                              // новый счёт и крупная сумма
  ({ row, from, to }) => passedOn(row, to) || cameJustNow(row, from),                                  // пришло и за час ушло дальше
  ({ row, to }) => !to.shop && distinct(between(to.in, row.time - 24 * HOUR, row.time + 24 * HOUR), 'from') >= 5, // много разных отправителей
  ({ row }) => LIMITS.some(limit => row.amount < limit && row.amount >= limit * 0.95),                 // чуть ниже круглой суммы
];
const LIMITS = [50_000, 100_000, 200_000, 300_000, 500_000, 1_000_000];

const isNight = row => hour(row.time) >= 23 || hour(row.time) < 6;
const fits = (came, gone) => came.amount >= 20_000 && gone.amount <= came.amount && gone.amount >= came.amount * 0.8;
const passedOn = (row, to) => between(to.out, row.time - 1, row.time + HOUR).some(next => fits(row, next));
const cameJustNow = (row, from) => between(from.in, row.time - HOUR - 1, row.time).some(before => fits(before, row));

export const RIVALS = [
  { id: 'dog', name: 'Пёс' },
  { id: 'any', name: 'Шесть простых правил из условия, хватает одного' },
  { id: 'two', name: 'Те же правила, но должны сработать два сразу' },
  { id: 'forest', name: 'Лес изоляции, это машинное обучение без учителя' },
];

/** Все способы на одном городе. Лесу разрешаем столько же тревог, сколько поднял пёс: свою границу он выбрать не умеет. */
export function checkRivals({ town: { rows, truth } }) {
  const isAlarm = rows.map(row => row.risk.score >= SUSPICIOUS), fired = simpleRules(rows), strange = forest(rows);
  const border = [...strange].sort((a, b) => b - a)[isAlarm.filter(Boolean).length - 1] ?? 1;
  const alarms = { dog: i => isAlarm[i], any: i => fired[i] > 0, two: i => fired[i] > 1, forest: i => strange[i] >= border };
  return Object.fromEntries(RIVALS.map(({ id }) => {
    const raised = rows.filter((row, i) => alarms[id](i)), found = raised.filter(row => truth.has(row.id)).length;
    return [id, { found, hidden: truth.size, extra: raised.length - found }];
  }));
}

/** Сложить сравнения многих городов. recall и precision значат то же, что в check.js. */
export const addRivals = list => RIVALS.map(({ id, name }) => {
  const sum = key => list.reduce((all, town) => all + town[id][key], 0);
  const found = sum('found'), extra = sum('extra');
  return { id, name, recall: found / (sum('hidden') || 1), precision: found / (found + extra || 1), extra };
});

/** Сколько простых правил сработало у каждого перевода, по порядку строк. */
export function simpleRules(rows) {
  const book = buildLedger(rows);
  return rows.map(row => {
    const from = book.get(row.from), to = book.get(row.to), usual = usualAmount(from, row);
    return RULES.filter(rule => rule({ row, from, to, usual })).length;
  });
}

/**
 * Лес изоляции: случайные деревья делят переводы на части, и чем раньше перевод остался один, тем он необычнее.
 * Правильных ответов не требует. Возвращает для каждой строки число от 0 до 1.
 */
export function forest(rows, { trees = 100, size = 256, seed = 1 } = {}) {
  const table = features(rows), random = randomFrom(seed), sample = Math.min(size, rows.length), deepest = Math.ceil(Math.log2(sample));
  const grow = (part, depth) => {
    const column = random.whole(0, table[0].length - 1), values = part.map(cells => cells[column]);
    const low = Math.min(...values), high = Math.max(...values);
    if (depth >= deepest || part.length < 2 || low === high) return { rest: usualDepth(part.length) };
    const border = random.between(low, high);
    return {
      column, border,
      less: grow(part.filter(cells => cells[column] < border), depth + 1),
      more: grow(part.filter(cells => cells[column] >= border), depth + 1),
    };
  };
  const grown = Array.from({ length: trees }, () => grow(Array.from({ length: sample }, () => random.pick(table)), 0));
  return table.map(cells => {
    const depth = grown.reduce((sum, tree) => sum + depthOf(tree, cells), 0) / trees;
    return 2 ** (-depth / usualDepth(sample));
  });
}

/** Что лес знает о переводе: сумма, час, возраст счёта, как часто и от скольких людей идут деньги. */
function features(rows) {
  const book = buildLedger(rows);
  return rows.map(row => {
    const from = book.get(row.from), to = book.get(row.to), usual = usualAmount(from, row) ?? book.typicalLarge;
    const near = list => between(list, row.time - 24 * HOUR, row.time + 24 * HOUR);
    return [
      Math.log(row.amount), Math.log(row.amount / (usual || 1)), Math.abs(hour(row.time) - 14), Math.log(1 + (row.age ?? 500)),
      between(from.out, row.time - HOUR, row.time + HOUR).length, to.shop ? 0 : distinct(near(to.in), 'from'),
      Math.min(2, total(near(from.in)) / row.amount), Math.min(2, total(near(to.out)) / row.amount),
    ];
  });
}

function depthOf(tree, cells, depth = 0) {
  if (tree.rest !== undefined) return depth + tree.rest;
  return depthOf(cells[tree.column] < tree.border ? tree.less : tree.more, cells, depth + 1);
}

/** На какой глубине в среднем кончается дерево из стольких строк. */
const usualDepth = count => (count < 2 ? 0 : 2 * (Math.log(count - 1) + 0.5772) - 2 * (count - 1) / count);
