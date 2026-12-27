// Образцы знаков для глаз пса: рисуем нужные буквы и цифры обычными шрифтами и запоминаем, как они выглядят.
import { findShapes, toGray, toGrid } from './shapes.js';

const FONTS = [
  'Segoe UI', 'Calibri', 'Arial', 'Tahoma', 'Verdana', 'Consolas',
  'Times New Roman', 'Courier New', 'Cambria', 'Trebuchet MS',
  'Microsoft Sans Serif', 'Bahnschrift', 'Roboto', 'Aptos Narrow',
];
const SIZES = [11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 25, 28, 32, 37, 43, 50]; // в пикселях
const SHIFTS = [0, 0.25, 0.5, 0.75]; // знак редко стоит ровно по точкам экрана, и от сдвига меняется его вид
const CELL = 60;

/**
 * letters: строка из всех знаков, которые бывают в номерах счетов.
 * all: примерные образцы всех шрифтов. closer(set): точные образцы одного шрифта, когда уже понятно, какой он.
 */
export function drawLetters(letters) {
  const canvas = new OffscreenCanvas(letters.length * CELL + 40, 80);
  const pen = canvas.getContext('2d', { willReadFrequently: true }), ready = new Map();

  const draw = (font, weight, size, shifts) => {
    const found = [];
    for (const shift of shifts) {
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.fillStyle = '#000';
      pen.font = `${weight} ${size}px "${font}"`;
      pen.textRendering = 'geometricPrecision'; // иначе браузер округлит сдвиг
      [...letters].forEach((letter, i) => pen.fillText(letter, 20 + i * CELL + shift, 60));
      const picture = toGray(pen.getImageData(0, 0, canvas.width, canvas.height));
      const shapes = findShapes(picture).filter(shape => shape.dark);
      [...letters].forEach((letter, i) => {
        const own = shapes.filter(shape => shape.x0 >= 10 + i * CELL && shape.x0 < 10 + (i + 1) * CELL);
        if (own.length === 1) found.push({ letter, ...toGrid(picture, own[0]) }); // знак из двух частей не берём
      });
    }
    const drawn = new Set(found.map(item => item.letter));
    // чёрточки не рисуются, но мешать буквам не должны
    if ([...letters].some(letter => /[\p{L}\d]/u.test(letter) && !drawn.has(letter))) return null;
    return {
      font,
      weight,
      size,
      height: found.reduce((sum, item) => sum + item.height, 0) / found.length,
      letters: found,
    };
  };

  const all = [];
  for (const font of FONTS.filter(name => installed(pen, name))) {
    for (const weight of [400, 700]) for (const size of SIZES) all.push(draw(font, weight, size, [0]));
  }

  return {
    all: all.filter(Boolean),
    closer({ font, weight, size }) {
      const key = `${weight} ${size} ${font}`;
      if (!ready.has(key))
        ready.set(key, [-0.5, 0, 0.5].map(more => draw(font, weight, size + more, SHIFTS)).filter(Boolean));
      return ready.get(key);
    },
  };
}

/** Есть ли шрифт на этом компьютере: если нет, браузер подставит запасной, и ширина текста совпадёт с ним. */
function installed(pen, font) {
  const width = family => { pen.font = `40px ${family}`; return pen.measureText('ACB0123456789').width; };
  return ['monospace', 'serif'].some(spare => width(`"${font}", ${spare}`) !== width(spare));
}
