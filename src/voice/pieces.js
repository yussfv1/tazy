// Подбирает записи под фразу. Если она записана целиком, берём её как есть. Если в ней другие числа, складываем её
// из кусков соседних записей: ищем путь, где стыков мало и каждый приходится на тихое место.
import { spoken } from './words.js';

/** Как звучит конец слова: фраза идёт дальше, запятая, точка или вопрос. */
export const endOf = mark => {
  const sign = mark.replace(/[«»]/g, '').at(-1) ?? '';
  return !sign ? '' : sign === '?' ? '?' : /[.!…]/.test(sign) ? '.' : ',';
};

// Насколько режет слух. Нужен такой конец слова → записан такой
const MISFIT = {
  '': { '': 0, ',': 1.2, '.': 2.5, '?': 3 }, ',': { ',': 0, '': 0.6, '.': 0.9, '?': 2 },
  '.': { '.': 0, ',': 1.2, '': 1.5, '?': 2 }, '?': { '?': 0, '.': 0.5, ',': 0.9, '': 1.2 },
};
const JOINT = 1, HIDDEN = 0.3, EDGE = 0.25, STEP = 0.3, OPENING = 0.4;
const PAUSE = { '': 0, ',': 170, '.': 400, '?': 440 }; // тишина на стыке, мс

/** data/voice.json → записи и указатель, где какое слово звучит. Строка файла: [слова, начало, [длина, пауза, длина…], края, тон]. */
export function openLines(list) {
  const where = new Map();
  const lines = list.map(([text, start, steps, edges, tones], line) => {
    let to = start;
    return text.split(' ').map((item, at, all) => {
      const mark = /[,.?]$/.test(item) ? item.at(-1) : '', word = mark ? item.slice(0, -1) : item;
      const from = to + (at ? steps[2 * at - 1] : 0);
      to = from + steps[2 * at];
      if (!where.has(word)) where.set(word, []);
      where.get(word).push([line, at]);
      return {
        mark, from, to, opens: !at || /[,.?]$/.test(all[at - 1]),
        edges: [Number(edges[2 * at]), Number(edges[2 * at + 1])], tones: [tones.charCodeAt(2 * at), tones.charCodeAt(2 * at + 1)],
      };
    });
  });
  return { lines, where };
}

/** Стык двух записей: в паузе его почти не слышно, посреди фразы важны тишина на краях и одинаковая высота голоса. */
const joint = (left, right, wanted) => (wanted ? HIDDEN
  : JOINT + EDGE * (left.edges[1] + right.edges[0]) + STEP * Math.max(0, Math.abs(left.tones[1] - right.tones[0]) - 1));

/** Самый гладкий способ сказать предложение. null: какого-то слова нет ни в одной записи. price: сколько просят за звук, его зовёт сборщик. */
export function cover(sentence, { lines, where }, price = () => 0) {
  let last = [];
  for (const [i, { word, mark }] of sentence.entries()) {
    const wanted = endOf(mark), pause = i ? endOf(sentence[i - 1].mark) : '', opens = !i || pause !== '';
    const next = (where.get(word) ?? []).map(([line, at]) => {
      const own = lines[line][at];
      const cost = MISFIT[wanted][own.mark] + (own.opens === opens ? 0 : OPENING) + price(line, at);
      if (!i) return { cost, line, at, own, back: null };
      let best = null, least = Infinity;
      for (const left of last) {
        const sum = left.cost + (left.line === line && left.at === at - 1 ? 0 : joint(left.own, own, pause));
        if (sum < least) { least = sum; best = left; }
      }
      return { cost: least + cost, line, at, own, back: best };
    });
    if (!next.length) return null;
    last = next;
  }
  let step = last.reduce((best, one) => (one.cost < best.cost ? one : best));
  const { cost } = step, path = [];
  for (; step; step = step.back) path.unshift(step);
  return { cost, path };
}

/** Путь по словам → куски звука. Соседние слова одной записи звучат одним куском, вместе со своими паузами. */
export function join(sentence, path) {
  const list = [];
  for (const [i, { line, at, own }] of path.entries()) {
    const back = path[i - 1], piece = list.at(-1);
    if (back && back.line === line && back.at === at - 1) piece.to = own.to;
    else list.push({ from: own.from, to: own.to, pause: 0 });
    list.at(-1).pause = PAUSE[endOf(sentence[i].mark)];
  }
  return list;
}

export const REST = 'Остальное показал на экране.';
const SHOWN = 'Показал на экране.';
/** Весь ответ. Предложение, для которого записей нет, пропускаем и честно говорим, что остальное на экране. */
export function piecesOf(text, records, split) {
  const all = spoken(text, split).map(sentence => ({ sentence, found: cover(sentence, records) })), rest = spoken(all.some(({ found }) => found) ? REST : SHOWN)[0];
  if (all.some(({ found }) => !found)) all.push({ sentence: rest, found: cover(rest, records) });
  return all.flatMap(({ sentence, found }) => (found ? join(sentence, found.path) : []));
}
