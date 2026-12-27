// Глаза пса, шаг 2: узнаём среди знаков номера счетов из открытого файла.
// Пёс знает только те буквы и цифры, из которых состоят эти номера. Весь остальной текст для него просто узор.
import { chains, findShapes, toGray, toGrid, waysToCut } from './shapes.js';

const FAR = 0.11;          // если знак отличается от образца сильнее, это другой знак
const SURE = 0.07;         // а в среднем по номеру отличие должно быть ещё меньше
// если другой знак подходит почти так же хорошо, пёс молчит: лучше пропустить, чем назвать чужой счёт
const DOUBT = 0.012;
const SHAPE_WEIGHT = 0.35; // насколько важна ширина знака
// пробел это когда и промежуток широкий, и середины знаков далеко (в долях высоты)
const SPACE = { gap: 0.44, step: 1.02 };
// как далеко стоит следующий знак. Если внутри номеров бывают чёрточки, то дальше: сами они не видны
const REACH = { usual: 0.65, marks: 1.3 };
const FONTS = 3;           // сколько шрифтов с этого экрана проверяем подробно

/**
 * names: номера счетов; samples: образцы знаков, drawLetters() из letters.js.
 * Возвращает функцию: картинка → [{ id, x, y, width, height }]
 */
export function reader(names, samples) {
  const known = new Set(names);
  const starts = new Set(names.flatMap(name => Array.from(name, (_, i) => name.slice(0, i + 1))));
  // чёрточка или пробел внутри номера: на картинке это просто пустое место
  const marks = [...new Set(names.join('').match(/[^\p{L}\d]/gu))];

  return image => {
    const picture = toGray(image), reach = marks.length ? REACH.marks : REACH.usual;
    const lines = chains(findShapes(picture), reach).map(shapes => ({ shapes, ways: [] }));
    const readAll = sets => {
      const found = [], used = new Map();
      for (const line of lines) for (let i = 0; i < line.shapes.length; i++) {
        if (!wordStart(line.shapes, i)) continue;
        const word = readWord(line, i, picture, sets, { starts, known, marks });
        if (!word) continue;
        const first = line.shapes[i], last = line.shapes[word.end - 1];
        found.push({ id: word.id, x: first.x0, y: first.y0, width: last.x1 - first.x0, height: first.y1 - first.y0 });
        used.set(word.set, (used.get(word.set) ?? 0) + 1);
      }
      return { found, fonts: [...used].sort((a, b) => b[1] - a[1]).slice(0, FONTS).map(([set]) => set) };
    };
    // Сначала читаем примерно, чтобы понять, какие тут шрифты. Потом ещё раз, уже по точным образцам этих шрифтов
    const { fonts } = readAll(samples.all);
    return readAll([...new Set(fonts.flatMap(samples.closer))]).found;
  };
}

/** Узкая единица стоит далеко от соседей, поэтому одного промежутка мало: смотрим ещё и на шаг между знаками. */
function wordStart(shapes, i) {
  if (i === 0) return true;
  const a = shapes[i - 1], b = shapes[i], height = b.y1 - b.y0;
  return b.x0 - a.x1 > height * SPACE.gap && (b.x0 + b.x1 - a.x0 - a.x1) / 2 > height * SPACE.step;
}
const wordEnd = (shapes, i) => i === shapes.length || wordStart(shapes, i);

/** Пробуем прочитать номер, который начинается со знака start. Шрифт берём тот, который подошёл лучше всего. */
function readWord({ shapes, ways }, start, picture, sets, { starts, known, marks }) {
  let best = null;
  const cuts = i => (ways[i] ??= waysToCut(picture, shapes[i]).map(way => way.map(shape => toGrid(picture, shape))));
  const height = shapes[start].y1 - shapes[start].y0;

  const step = (set, i, id, sum, margin) => {
    if (known.has(id) && wordEnd(shapes, i)) {
      const far = sum / id.length;
      if (far < SURE && margin > DOUBT && (!best || far < best.far)) best = { id, far, end: i, set };
    }
    if (i >= shapes.length) return;
    if (i > start && wordStart(shapes, i) && !marks.includes(id.at(-1))) {
      for (const mark of marks) if (starts.has(id + mark)) step(set, i, id + mark, sum, margin);
      return;
    }
    for (const way of cuts(i)) {
      let text = id, total = sum, least = margin;
      for (const grid of way) {
        // Быстрый отсев: такого начала нет ни у одного счёта, дальше можно не смотреть
        if (
          !text && !set.letters.some(sample => starts.has(sample.letter) && distance(grid, sample, FAR) < FAR))
          { text = null; break; }
        const { letter, near, second } = nearest(set, grid);
        text += letter;
        if (!letter || !starts.has(text)) { text = null; break; }
        total += near;
        least = Math.min(least, second - near);
      }
      if (text) step(set, i + 1, text, total, least);
    }
  };
  for (const set of sets)
    if (Math.abs(set.height - height) <= Math.max(1, height * 0.1)) step(set, start, '', 0, Infinity);
  return best;
}

/** На какой знак образца это похоже больше всего и насколько отстаёт следующий. */
function nearest(set, grid) {
  let letter = '', near = FAR, second = FAR;
  for (const sample of set.letters) {
    const far = distance(grid, sample, letter === sample.letter ? near : second);
    if (far >= second) continue;
    if (sample.letter === letter) near = Math.min(near, far);
    else if (far < near) { second = near; near = far; letter = sample.letter; } else second = far;
  }
  return { letter, near, second };
}

function distance(a, b, limit) {
  const count = a.cells.length, stop = limit * count;
  let sum = SHAPE_WEIGHT * (a.shape - b.shape) ** 2 * count;
  for (let i = 0; i < count && sum < stop; i++) sum += (a.cells[i] - b.cells[i]) ** 2;
  return sum < stop ? sum / count : Infinity;
}
