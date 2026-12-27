// История для вступления: переводы из нашего примера и одна цепочка среди них. Числа настоящие, из файла.
import { analyze } from '../core/analyze.js';
import { readTransactions } from '../core/csv.js';
import { DAY, HOUR } from '../core/words.js';
import { pickShow } from '../dog/show.js';
import { ownFile } from '../ui/own-file.js';

/**
 * @returns {{ dots: {x, y, hot}[], links: {amount, time}[], score: number }} x и y от 0 до 1: день месяца и время
 * суток. hot: какой это шаг цепочки
 */
export async function readStory() {
  const { rows } = readTransactions(await ownFile('data/transactions.csv')), { item } = pickShow(analyze(rows));
  const start = Math.floor(rows[0].time / DAY), days = Math.floor(rows.at(-1).time / DAY) - start + 1;
  const steps = new Map(item.rows.map((row, i) => [row.id, i]));
  return {
    score: item.score,
    links: item.rows.map(({ amount, time }) => ({ amount, time })),
    // Внутри одного дня точки раздвигаем в стороны, а пять точек цепочки ставим рядом по порядку
    dots: rows.map(({ id, time }, i) => {
      const hot = steps.get(id) ?? -1, aside = hot < 0 ? 0.15 + ((i * 7919) % 101) / 144 : hot * 0.3 - 0.1;
      return { x: (Math.floor(time / DAY) - start + aside) / days, y: (time % DAY) / HOUR / 24, hot };
    }),
  };
}
