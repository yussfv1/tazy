// Проверяем границы и веса из src/core/nose.js: двигаем их в обе стороны и смотрим, что изменится.
// Если на файле организаторов не меняется ничего, значит, границы под него не подогнаны.
// Запуск: npm run limits. Идея и первая версия: kassenovzhalgas-afk, issue #17
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { decodeFile } from '../src/core/table.js';
import { NOSE } from '../src/core/nose.js';
import { SUSPICIOUS } from '../src/core/score.js';
import { DAY, HOUR, transfers } from '../src/core/words.js';
import { addUp, checkTown } from '../src/fox/check.js';

/** Что двигаем: название, где лежит граница, меньше и больше нынешней, в каких единицах. */
export const LIMITS = [
  ['Цепочка: сколько часов деньги лежат на счёте', NOSE.chain, 'wait', [3, 24], HOUR],
  ['Скачок суммы: во сколько раз выше обычной', NOSE.amount, 'ratio', [7, 16], 1],
  ['Сборщик: сколько разных людей', NOSE.collector, 'payers', [3, 8], 1],
  ['Дробление: сколько переводов', NOSE.split, 'count', [2, 5], 1],
  ['Дробление: сколько процентов до круглой суммы', NOSE.split, 'near', [90, 98], 0.01],
  ['Ночная серия: сколько переводов', NOSE.night, 'count', [2, 5], 1],
  ['Телепорт: скорость самолёта, км/ч', NOSE.teleport, 'flight', [500, 1500], 1],
  ['Кольцо: за сколько суток', NOSE.ring, 'period', [0.5, 7], DAY],
];

const file = decodeFile(readFileSync(new URL('../data/transactions.csv', import.meta.url)));
export const alarms = () =>
  analyze(readTransactions(file).rows).rows.filter(row => row.risk.score >= SUSPICIOUS).map(row => row.id);

/** Временно ставит другую границу, считает и возвращает прежнюю. */
export function withLimit([, box, key, , unit], value, count) {
  const now = box[key];
  box[key] = value * unit;
  try { return count(); } finally { box[key] = now; }
}

/** Веса, с которыми признак поднимает тревогу один: на столько их сдвигаем все сразу. */
export const SHIFTS = [-5, 5];
const strong = box => [...(box.weight >= SUSPICIOUS ? [box] : []), ...Object.values(box)
  .filter(value => value && typeof value === 'object' && !Array.isArray(value)).flatMap(strong)];

export function withWeights(shift, count) {
  const signs = strong(NOSE), usual = signs.map(({ weight }) => weight);
  signs.forEach(sign => { sign.weight += shift; });
  try { return count(); } finally { signs.forEach((sign, i) => { sign.weight = usual[i]; }); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const usual = new Set(alarms());
  const show = value => {
    const found = alarms(), same = found.length === usual.size && found.every(id => usual.has(id));
    const { recall, extra } = addUp(Array.from({ length: 60 }, (_, i) => checkTown(5000 + i)));
    console.log(
      `  ${String(value).padEnd(14)} файл: ${transfers(found.length)}${same ? ', те же самые' : ', ДРУГИЕ'}. 60 городов: нашёл `
        + `${(recall * 100).toFixed(1).replace('.', ',')}%, зря залаял ${extra}`);
  };
  console.log('Границы как сейчас');
  show('');
  for (const limit of LIMITS) {
    const [name, box, key, values, unit] = limit;
    console.log(`\n${name}, сейчас ${Math.round(box[key] / unit * 100) / 100}`);
    for (const value of values) withLimit(limit, value, () => show(value));
  }
  const weights = strong(NOSE).map(({ weight }) => weight);
  console.log(`\nВеса сильных признаков, сейчас от ${Math.min(...weights)} до ${Math.max(...weights)}`);
  for (const shift of SHIFTS) withWeights(shift, () => show(`все на ${shift > 0 ? '+' : ''}${shift}`));
}
