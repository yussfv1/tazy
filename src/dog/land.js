// Степь за псом: небо, холмы, снег, сухая трава и туча. Только числа, чужих данных тут нет, поэтому можно строкой.

const n = value => value.toFixed(1);

/** Мягкая линия холмов от края до края. shift сдвигает её, когда пёс бежит. */
function ridge(width, floor, base, height, length, shift) {
  let d = `M-2 ${n(floor)}`;
  for (let x = -2; x <= width + 10; x += 8) {
    const a = (x + shift) / length;
    d += `L${x} ${n(base - height * (0.5 + 0.5 * Math.sin(a)) - height * 0.25 * Math.sin(a * 2.3))}`;
  }
  return `${d}V${n(floor)}Z`;
}

/** Сухая степная трава торчит из-под снега. */
const grass = (x, y, size) =>
  `<path class="grass" d="M${n(x)} ${n(y)}q${n(-2 * size)} ${n(-6 * size)} ${n(-6 * size)} ${n(-10 * size)}M${n(x + size)} ${n(y)}q0 ${n(-8 * size)} ${n(1.5 * size)} ${n(-14 * size)}M${n(x + 2 * size)} ${n(y)}q${n(3 * size)} ${n(-5 * size)} ${n(8 * size)} ${n(-8 * size)}"/>`;

/** Туча приходит вместе с тревогой. На ней лежат слова пса, а нижний край провисает к его морде. */
export function cloud(width, edge, tip) {
  const right = Math.max(width, tip + 70);
  const line = low =>
    `M-2 -400H${n(right + 2)}V${n(edge - 5 + low)}C${n(tip + 44)} ${n(edge - 6 + low)} ${n(tip + 24)} ${n(edge + 7 + low)} ${n(tip)} ${n(edge + 7 + low)}S${n(tip - 46)} ${n(edge - 4 + low)} ${n(tip - 84)} ${n(edge - 2 + low)}S${n(tip * 0.34)} ${n(edge + 7 + low)} -2 ${n(edge + 1 + low)}Z`;
  return `<path class="cloud-back" d="${line(5)}"/><path class="cloud-front" d="${line(0)}"/>`;
}

export function landscape({ W, H, top, bottom }, { horizon }, { sun, route }, shift) {
  const room = bottom - top, tall = Math.min(46, room * 0.2);
  return [
    sun ? `<circle class="sun" cx="${n(W * 0.87)}" cy="${n(top + 8)}" r="${n(Math.min(20, W * 0.05))}"/>` : '',
    `<path class="far" d="${ridge(W, H, horizon - 3, tall, W * 0.17, shift * 0.2 + W * 0.52)}"/>`,
    `<path class="near" d="${ridge(W, H, horizon + 3, tall * 0.5, W * 0.23, shift * 0.45 + W * 0.2)}"/>`,
    `<path class="snow" d="${ridge(W, H, horizon + 9, 7, W * 0.31, shift * 0.8 + W * 0.1)}"/>`,
    // под суммами трава мешает читать
    route?.sums ? '' : grass(W * 0.06, horizon + 13, 0.6) + grass(W * 0.61, horizon + 10, 0.5),
    `<path class="drift" d="${ridge(W, H, bottom + 2, 6, W * 0.26, shift + W * 0.6)}"/>`,
  ].join('');
}
