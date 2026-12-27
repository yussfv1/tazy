// Как пёс сторожил бы целый месяц. Переводы приходят по одному, и что будет дальше, он не знает.
// Смотрим, сколько раз он залаял зря, успевал ли до конца цепочки и угадывал ли, когда деньги уйдут дальше.
// Запуск: npm run duty
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { decodeFile } from '../src/core/table.js';
import { MINUTE, plural, times } from '../src/core/words.js';
import { Duty } from '../src/dog/duty.js';
import { Town } from '../src/fox/town.js';

const TOWNS = Number(process.argv[2] ?? 10);

/**
 * @param truth номера переводов, на которые лаять надо. Если правильных ответов нет, берём дела, которые пёс нашёл
 * бы по всему файлу сразу
 * @returns barks: перевод → тревога про него (иногда пёс понимает, что тот странный, только позже), extra: сколько раз залаял
 *   зря, chains: успел ли до конца
 * цепочек, misses: ошибки прогнозов
 */
export function liveMonth(rows, truth = null) {
  const duty = new Duty(), barks = new Map();
  for (const row of rows) for (const alarm of duty.add([row])) barks.set(alarm.row.id, alarm);

  const { cases } = analyze(rows), real = truth ?? new Set(cases.flatMap(item => item.rows.map(row => row.id)));
  const trails = cases.filter(item => item.kind === 'chain').map(item => item.rows);
  return {
    barks,
    extra: [...barks.keys()].filter(id => !real.has(id)).length,
    chains: trails.map(trail => {
      const step = trail.findIndex(row => barks.has(row.id));
      return { step, left: step < 0 ? 0 : (trail.at(-1).time - trail[step].time) / MINUTE };
    }),
    misses: trails.flatMap(trail => trail.slice(1).flatMap((row, i) => {
      const next = barks.get(trail[i].id)?.next;
      return next ? [Math.abs(row.time - next.time) / MINUTE] : [];
    })),
  };
}

/** Складывает месяцы. left: сколько минут оставалось до конца цепочек, на которые пёс залаял с первого перевода. */
export function addMonths(months) {
  const all = key => months.flatMap(month => month[key]), up = (a, b) => a - b, chains = all('chains');
  return {
    barks: months.reduce((sum, month) => sum + month.barks.size, 0),
    extra: months.reduce((sum, month) => sum + month.extra, 0),
    chains: chains.length,
    left: chains.filter(({ step }) => step === 0).map(({ left }) => Math.round(left)).sort(up),
    misses: all('misses').map(Math.round).sort(up),
  };
}

export const middle = list => list[list.length >> 1];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { rows } = readTransactions(decodeFile(readFileSync(new URL('../data/transactions.csv', import.meta.url))));
  show('Файл организаторов', [liveMonth(rows)]);
  console.log(`\nТеперь ${plural(TOWNS, 'город', 'города', 'городов')}, которых пёс не видел. Подождите полминуты.`);
  show('Новые города', Array.from({ length: TOWNS }, (_, i) => {
    const town = new Town(5000 + i);
    return liveMonth(town.rows, town.truth);
  }));
}

function show(title, months) {
  const { barks, extra, chains, left, misses } = addMonths(months);
  console.log(`\n=== ${title}`);
  console.log(`Залаял ${times(barks)}, из них зря ${times(extra)}.`);
  console.log(
    `Цепочек: ${chains}. Залаял с первого же перевода: ${left.length}. До последнего перевода оставалось от ${left[0]} до ${left.at(-1)} мин.`);
  console.log(
    `Предсказал ${times(misses.length)}, когда деньги уйдут дальше. Обычно ошибался на ${middle(misses)} мин, сильнее всего на `
      + `${misses.at(-1)} мин.`);
}
