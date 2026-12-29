// Подписи стрелок: что написать и куда поставить, чтобы текст не лёг на счета, на чужой след и на другую подпись.
import { clock, day, money, transfers } from '../core/words.js';
import { total } from '../core/ledger.js';
import { pointAt, pointsOn } from './curve.js';

export const LINE = 17;       // высота строки
const LETTER = { sum: 8.3, rest: 7.2, id: 9, role: 7.7 }; // ширина буквы с запасом: сумма и номер жирные и крупнее
const FROM_TRAIL = 10;        // от подписи до следа
export const ABOVE = 12; // ровная стрелка: на сколько сумма выше неё
export const BELOW = 22; // и на сколько время ниже
const AIR = 6;                // а от суммы до кружков по бокам не меньше этого
const SHIFTS = [0, -0.08, 0.08, -0.16, 0.16, -0.23, 0.23]; // места вдоль стрелки, которые пробуем
const MAX_ID = 12, TAIL = 6; // длинный номер на графе сокращаем до «…345678»
// какую часть подписи можно закрыть, чтобы она читалась. В густом графе меньше
const COVERED = { few: 0.1, many: 0.03 };
const FAN = 3, MANY = 6;      // веер: столько стрелок у одного счёта. Когда их совсем много, пишем только суммы

export const shortId = id => (id.length > MAX_ID ? `…${id.slice(-TAIL)}` : id);

/** Что написать у каждой стрелки дела: сумму, время и город, если дело в нём. */
export function labelWords({ links, city, dated }) {
  const hot = links.filter(link => link.hot.length), when = dated ? clock : clockOrDate(hot);
  return new Map(hot.map(link => [link.key, labelLines(link.hot, when, city)]));
}

/** Самая длинная сумма на стрелках, в точках. */
export const sumWidth = words => Math.max(0, ...[...words.values()].map(([sum]) => sum.length)) * LETTER.sum;

/** Подпись для каждой стрелки дела: строки текста и точка, где у них середина. */
export function placeLabels(links, nodes, { words, center, width }) {
  const beside = center ? new Map() : besideNodes(links, nodes, words);
  const hot = links.filter(link => link.hot.length && !beside.has(link.key)), taken = nodes.flatMap(nodeBoxes);
  const labels = hot.map(link => {
    const [out, into] = ['from', 'to'].map(end => hot.filter(other => other[end] === link[end]).length);
    const crowd = Math.max(out, into) >= MANY || Math.min(out, into) >= FAN; // «каждый платил каждому»
    const lines = words.get(link.key).slice(0, crowd ? 1 : undefined);
    const fan = into >= FAN ? 0.3 : out >= FAN ? 0.7 : 0, places = words => spotsFor(link.curve, words, center, fan);
    return { key: link.key, lines, trail: pointsOn(link.curve), places, spots: places(lines), best: null };
  });
  const choose = label => {
    const others = labels.filter(other => other !== label);
    const cost = spot => spot.cost
      + 8 * sum(taken.map(box => overlap(spot, box)))
      + 6 * sum(others.map(({ best }) => (best ? overlap(spot, best) : 0)))
      + 60 * sum(others.map(({ trail }) => trail.filter(point => inside(spot, point)).length))
      + (spot.split ? 0 : 30 * label.trail.filter(point => inside(spot, point)).length)
      + 90 * (Math.max(0, 4 - spot.left) + Math.max(0, spot.right - width + 4));
    label.best = label.spots.map(spot => [cost(spot), spot]).sort((a, b) => a[0] - b[0])[0][1];
  };
  // Каждая подпись выбирает лучшее место среди остальных. Со второго раза она уже знает, где встали все
  for (let round = 0; round < 3; round++) labels.forEach(choose);
  // кому всё равно тесно, тот пишет одну сумму: время есть в таблице
  for (const label of labels) {
    const boxes = [...taken, ...labels.filter(other => other !== label).map(({ best }) => best)];
    if (label.lines.length < 2 || covered(label.best, boxes) <= COVERED.many) continue;
    label.lines = label.lines.slice(0, 1);
    label.spots = label.places(label.lines);
    choose(label);
  }
  const amount = new Map(hot.map(({ key, hot: rows }) => [key, total(rows)]));
  const shown = readable(labels.sort((a, b) => amount.get(b.key) - amount.get(a.key)), taken);
  return new Map([...beside, ...shown.map(({ key, lines, best }) => [key, { ...best, lines }])]);
}

/**
 * Когда стрелок много, подписи ложатся друг на друга, и не прочитать ни одной. Тогда оставляем крупные суммы, а
 * остальные видны, если навести на стрелку, и в таблице под графом.
 */
function readable(labels, taken) {
  const shown = [], most = labels.length > MANY ? COVERED.many : COVERED.few;
  for (const label of labels) {
    if (covered(label.best, [...taken, ...shown.map(({ best }) => best)]) <= most) shown.push(label);
  }
  return shown;
}

/** Какую часть подписи закрывает кружок, номер или другая подпись. */
const covered = (spot, boxes) => Math.max(0, ...boxes.map(box => overlap(spot, box)))
  / ((spot.right - spot.left) * (spot.bottom - spot.top));

/**
 * Чью сумму писать у номера счёта. У соседа это только его перевод со своим счётом: сборщику платят многие, и чужая
 * сумма у его номера соврала бы. Она останется на своей стрелке.
 */
export const captionLink = ({ id, parent }, links, busy = new Set()) => links.find(({ key, from, to, hot }) =>
  hot.length && !busy.has(key) && [from, to].includes(id) && (!parent || [from, to].includes(parent)));

/** Если номер счёта стоит сбоку от кружка, сумму пишем под ним, а стрелка остаётся чистой. */
function besideNodes(links, nodes, words) {
  const labels = new Map();
  for (const node of nodes.filter(({ aside, place, wallet }) => aside && place === 'main' && !wallet)) {
    const link = captionLink(node, links, labels);
    if (!link) continue;
    const lines = linesOf(node, words.get(link.key));
    const x = node.x + node.aside * (node.r + 9);
    const y = node.y + 13;
    const far = x + node.aside * lineWidth(lines);
    labels.set(link.key, {
      lines, beside: node.aside, x, y, left: Math.min(x, far), right: Math.max(x, far), top: y - 13, bottom: y + 4,
    });
  }
  return labels;
}

const lineWidth = ([first, ...rest]) => first.length * LETTER.sum
  + (rest.length ? 7 + rest.join(', ').length * LETTER.rest : 0);
export const roleWidth = ({ role = '', place, dense }) => (place === 'main' && !dense ? role.length * LETTER.role : 0);
/** Ширина подписи сбоку от кружка: в первой строке номер и роль, во второй сумма и время. */
export const captionWidth = (node, lines) => (
  node.more
    ? 0
    : Math.max(
      shortId(node.id).length * LETTER.id + (roleWidth(node) && 7 + roleWidth(node)),
      node.place === 'main' && lines ? lineWidth(linesOf(node, lines)) : 0));
const linesOf = ({ short }, lines) => (short ? lines.slice(0, 1) : lines);

/** Сумма, время и город, если дело в нём. Банкомат видно по значку на счёте. */
function labelLines(rows, when, city) {
  const [row] = rows;
  if (rows.length > 1) return [money(total(rows)), transfers(rows.length)];
  return [money(row.amount), when(row.time), city && row.city].filter(Boolean);
}

/** Дело за один день: на стрелках хватает времени. Если оно тянулось дольше, пишем и число. */
function clockOrDate(links) {
  const days = new Set(links.flatMap(link => link.hot).map(row => day(row.time)));
  const short = time => new Date(time).toISOString().slice(5, 10).split('-').reverse().join('.');
  return time => (days.size > 1 ? `${short(time)}, ${clock(time)}` : clock(time));
}

/**
 * Места для подписи: над стрелкой (у кольца снаружи), под ней или прямо на следе. Ровной стрелке сумму ставим
 * сверху, а время снизу.
 * В веере только на следе и ближе к отдельному счёту (fan), иначе непонятно, чья это сумма.
 */
function spotsFor(curve, lines, center, fan) {
  const wide = lines.map((line, i) => line.length * (i ? LETTER.rest : LETTER.sum));
  const w = Math.max(...wide) / 2;
  const h = lines.length * LINE / 2;
  const spots = [];
  const flat = !fan
    && !center
    && lines.length > 1
    && curve.every(point => Math.abs(point.y - curve[0].y) < 2)
    && curve[3].x - curve[0].x > wide[0] + AIR;
  if (flat) {
    const { x, y } = pointAt(curve, 0.5);
    spots.push({
      x, y, split: true, left: x - w, right: x + w, top: y - ABOVE - LINE,
      bottom: y + BELOW + (lines.length - 2) * LINE + 4, cost: -20,
    });
  }
  for (const shift of SHIFTS) {
    const { x, y, angle } = pointAt(curve, (fan || 0.5) + shift), turn = angle * Math.PI / 180;
    let nx = Math.sin(turn), ny = -Math.cos(turn);
    if (center ? nx * (x - center.x) + ny * (y - center.y) < 0 : ny > 0) { nx = -nx; ny = -ny; }
    const distance = Math.abs(w * nx) + Math.abs(h * ny) + FROM_TRAIL;
    for (const [side, extra] of fan ? [[0, 0]] : [[1, 0], [-1, 25], [0, 60]]) {
      const cx = x + nx * distance * side, cy = y + ny * distance * side;
      spots.push({
        x: cx, y: cy, left: cx - w, right: cx + w, top: cy - h, bottom: cy + h, cost: extra + Math.abs(shift) * 160,
      });
    }
  }
  return spots;
}

/** Номер над кружком: откуда начинается строка. */
export const OVER = { x: 8, y: 9 };

/** Половина ширины номера под кружком. */
export const idHalf = ({ id, more }) => (more ? 0 : shortId(id).length * 4.1);

export const roleHalf = ({ role = '' }) => role.length * 3.3;

/** Что занял счёт: кружок, номер и роль под ним. */
export function nodeBoxes(node) {
  const { x, y, r, id, place, dense, more, date, aside, over } = node;
  const box = (half, top, bottom) => ({ left: x - half, right: x + half, top: y + top, bottom: y + bottom });
  if (more) return [box(r, -r, r)];
  const main = place === 'main', low = r > 20 ? 7 : 0; // на крупном кружке внизу стоит оценка, строки под ним ниже
  if (over) {
    const from = x - aside * OVER.x, to = from + aside * idHalf(node) * 2;
    return [
      box(r + 2, -r - 2, r + 2 + low),
      { left: Math.min(from, to), right: Math.max(from, to), top: y - r - OVER.y - 13, bottom: y - r - OVER.y + 3 },
    ];
  }
  if (aside) {
    const long = 9 + captionWidth(node);
    return [
      box(r + 2, -r - 2, r + 2 + low),
      { left: x + (aside > 0 ? r : -r - long), right: x + (aside > 0 ? r + long : -r), top: y - 14, bottom: y + 14 },
    ];
  }
  return [
    box(r + 2, -r - 2, r + 2), box(idHalf(node), r + 2, r + 21 + low),
    date && { left: x + 10 - date.length * 7.8, right: x + 12, top: y - r - 26, bottom: y - r - 8 },
    main && !dense && box(roleHalf(node), r + 21 + low, r + 38 + low),
  ].filter(Boolean);
}

const overlap = (a, b) =>
  Math.max(0,
    Math.min(a.right, b.right) - Math.max(a.left, b.left))
    * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const inside = (box, point) => point.x > box.left && point.x < box.right && point.y > box.top && point.y < box.bottom;
const sum = list => list.reduce((all, value) => all + value, 0);
