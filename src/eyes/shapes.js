// Глаза пса, шаг 1: из картинки достаём отдельные знаки.
// Знак это пятно, которое темнее или светлее своего фона. Что он значит, решает read.js.

export const GRID = { w: 10, h: 14 };
const BLOCK = 8;       // картинку делим на квадратики и в каждом смотрим самое тёмное и самое светлое место
const CONTRAST = 56;   // если разница меньше, текста там нет
const EDGE = 0.56;     // где проходит граница знака между его цветом и фоном
const SIZE = { min: 6, max: 64 };

/** Цветная картинка в яркость. */
export function toGray({ data, width, height }) {
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4)
    gray[i] = (data[p] * 77 + data[p + 1] * 151 + data[p + 2] * 28) >> 8;
  return { gray, width, height };
}

/** Граница между знаком и фоном в каждом квадратике, с оглядкой на соседние. */
function borders({ gray, width, height }) {
  const across = Math.ceil(width / BLOCK), down = Math.ceil(height / BLOCK);
  const low = new Uint8Array(across * down).fill(255), high = new Uint8Array(across * down);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / BLOCK) * across;
    for (let x = 0; x < width; x++) {
      const value = gray[y * width + x], b = row + (x >> 3);
      if (value < low[b]) low[b] = value;
      if (value > high[b]) high[b] = value;
    }
  }
  const dark = new Int16Array(across * down).fill(-1), light = new Int16Array(across * down).fill(256);
  for (let y = 0; y < down; y++) for (let x = 0; x < across; x++) {
    let min = 255, max = 0;
    for (let v = Math.max(0, y - 1); v <= Math.min(down - 1, y + 1); v++)
      for (let u = Math.max(0, x - 1); u <= Math.min(across - 1, x + 1); u++) {
      min = Math.min(min, low[v * across + u]);
      max = Math.max(max, high[v * across + u]);
    }
    if (max - min < CONTRAST) continue;
    dark[y * across + x] = min + (max - min) * EDGE;
    light[y * across + x] = max - (max - min) * EDGE;
  }
  return { across, dark, light };
}

/** Все знаки картинки: тёмные на светлом и светлые на тёмном. Каждый это рамка { x0, y0, x1, y1, dark }. */
export function findShapes(picture) {
  const border = borders(picture);
  return [true, false].flatMap(dark => spots(picture, border, dark));
}

/** Соседние точки одного цвета собираем в пятна: идём по строкам и склеиваем отрезки, которые касаются. */
function spots({ gray, width, height }, border, dark) {
  const parent = [], box = [], limits = dark ? border.dark : border.light;
  const root = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  let above = [];
  for (let y = 0; y < height; y++) {
    const line = [], row = (y >> 3) * border.across;
    let from = -1, scan = 0;
    for (let x = 0; x <= width; x++) {
      const value = gray[y * width + x], limit = limits[row + (x >> 3)];
      const ink = x < width && (dark ? value < limit : value > limit);
      if (ink && from < 0) from = x;
      if (ink || from < 0) continue;
      const id = parent.length;
      parent.push(id);
      box.push({ x0: from, y0: y, x1: x, y1: y + 1 });
      while (scan < above.length && above[scan].to < from) scan++;
      for (let k = scan; k < above.length && above[k].from <= x; k++) {
        const a = root(above[k].id), b = root(id);
        if (a === b) continue;
        const [keep, drop] = a < b ? [a, b] : [b, a], main = box[keep], extra = box[drop];
        parent[drop] = keep;
        main.x0 = Math.min(main.x0, extra.x0); main.y0 = Math.min(main.y0, extra.y0);
        main.x1 = Math.max(main.x1, extra.x1); main.y1 = Math.max(main.y1, extra.y1);
      }
      line.push({ from, to: x, id });
      from = -1;
    }
    above = line;
  }
  return box.filter((shape, i) => {
    const w = shape.x1 - shape.x0, h = shape.y1 - shape.y0;
    return parent[i] === i && h >= SIZE.min && h <= SIZE.max && w <= h * 6;
  }).map(shape => ({ ...shape, dark }));
}

/**
 * Мелкие буквы иногда слипаются. Как их разрезать, заранее неизвестно, поэтому предлагаем несколько способов,
 * а read.js выберет тот, где получились знакомые знаки. Каждый способ это список знаков слева направо.
 */
export function waysToCut(picture, shape) {
  const { x0, x1, y0, y1, dark } = shape, h = y1 - y0, w = x1 - x0, ways = [[shape]];
  if (w <= h) return ways;
  const ink = [];
  for (let x = x0; x < x1; x++) {
    let sum = 0;
    for (let y = y0; y < y1; y++) {
      const value = picture.gray[y * picture.width + x];
      sum += dark ? 255 - value : value;
    }
    ink.push(sum);
  }
  for (let count = Math.max(2, Math.round(w / h)); count <= Math.min(8, Math.round(w / (h * 0.6))); count++) {
    const step = w / count, even = [], pale = [];
    for (let i = 1; i < count; i++) {
      const middle = Math.round(i * step), reach = Math.max(1, Math.floor(step * 0.25));
      let best = middle;
      for (let x = middle - reach; x <= middle + reach; x++) if (ink[x] < ink[best]) best = x;
      even.push(x0 + middle);
      pale.push(x0 + best);
    }
    // Режем поровну или по самому бледному столбику рядом. Этот столбик то лишний, то часть соседа
    for (const [cuts, skip] of [[pale, 1], [pale, 0], [even, 0]]) {
      ways.push([x0, ...cuts].map((cut, i) => ({ ...shape, x0: i ? cut + skip : cut, x1: cuts[i] ?? x1 })));
    }
  }
  return ways;
}

/**
 * Знаки одной строки, которые стоят рядом и одной высоты, собираем в цепочки. Так выглядят цифры и большие буквы.
 * reach: как далеко может стоять следующий знак, в долях высоты
 */
export function chains(shapes, reach) {
  const sorted = [...shapes].sort((a, b) => a.x0 - b.x0), last = new Map(), found = [];
  for (const shape of sorted) {
    const height = shape.y1 - shape.y0, slack = 1 + height * 0.1;
    let best = null;
    for (let bottom = Math.ceil(shape.y1 - slack); bottom <= shape.y1 + slack; bottom++) {
      const chain = last.get(`${shape.dark} ${bottom}`), before = chain?.at(-1);
      if (!before || Math.abs(before.y0 - shape.y0) > slack) continue;
      const gap = shape.x0 - before.x1;
      if (gap < -2 || gap > height * reach || (best && gap >= best.gap)) continue;
      best = { chain, gap, key: `${shape.dark} ${bottom}` };
    }
    const chain = best?.chain ?? [];
    if (best) last.delete(best.key); else found.push(chain);
    chain.push(shape);
    last.set(`${shape.dark} ${shape.y1}`, chain);
  }
  return found;
}

/** Знак в маленькую сетку: так можно сравнить знаки разного размера. */
export function toGrid({ gray, width }, { x0, y0, x1, y1, dark }) {
  let low = 255, high = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const value = gray[y * width + x];
    if (value < low) low = value;
    if (value > high) high = value;
  }
  const cells = new Float32Array(GRID.w * GRID.h), w = x1 - x0, h = y1 - y0, range = Math.max(1, high - low);
  for (let gy = 0; gy < GRID.h; gy++) {
    const top = gy * h / GRID.h, bottom = (gy + 1) * h / GRID.h;
    for (let gx = 0; gx < GRID.w; gx++) {
      const left = gx * w / GRID.w, right = (gx + 1) * w / GRID.w;
      let sum = 0;
      for (let y = Math.floor(top); y < bottom; y++) {
        const tall = Math.min(y + 1, bottom) - Math.max(y, top);
        for (let x = Math.floor(left); x < right; x++) {
          const value = gray[(y0 + y) * width + x0 + x];
          sum += (dark ? high - value : value - low) * tall * (Math.min(x + 1, right) - Math.max(x, left));
        }
      }
      cells[gy * GRID.w + gx] = sum / range / ((bottom - top) * (right - left));
    }
  }
  return { cells, shape: Math.log(w / h), height: h };
}
