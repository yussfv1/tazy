// Чем рисуем вступление: плавность движения, кружок, надпись и пёс.
const LAYERS = [
  ['tail', '--coat'], ['coat', '--coat'], ['light', '--tan'], ['dark', '--coat-dark'], ['collar', '--collar'],
];


export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const part = (time, from, to) => clamp((time - from) / (to - from));
export const soft = t => t * t * (3 - 2 * t);
export const pop = t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; // чуть больше нужного и обратно
export const mix = (a, b, t) => a + (b - a) * t;

const paths = new Map();
export const shape = d => { if (!paths.has(d)) paths.set(d, new Path2D(d)); return paths.get(d); };

/** Пёс из src/dog/art.js. tail: на сколько градусов отвёл хвост. */
export function draw({ pen, color }, item, x, y, size, tail) {
  pen.save();
  pen.translate(x, y);
  pen.scale(size, size);
  for (const [layer, tone] of LAYERS) {
    if (!item[layer]) continue;
    pen.save();
    if (layer === 'tail' && tail) {
      const [jx, jy] = item.joint;
      pen.translate(jx, jy);
      pen.rotate(tail * Math.PI / 180);
      pen.translate(-jx, -jy);
    }
    pen.fillStyle = color(tone);
    pen.fill(shape(item[layer]));
    pen.restore();
  }
  pen.restore();
}

export function circle(pen, x, y, r) { pen.beginPath(); pen.arc(x, y, r, 0, Math.PI * 2); }

export function text({ pen, color }, words, size, tone, weight = 500) {
  pen.font = `${weight} ${size}px ${color('font')}`;
  pen.fillStyle = color(tone);
  for (const { word, x, y } of words) pen.fillText(word, x, y);
}
