// Подписи стрелок: что написать и куда поставить, чтобы текст не лёг на счета, на чужой след и на другую подпись.
import { channelName, clock, day, money, transfers } from '../core/words.js';
import { total } from '../core/ledger.js';
import { pointAt, pointsOn } from './curve.js';

export const LINE = 17;       // высота строки
const LETTER = 7.4;           // средняя ширина буквы
const FROM_TRAIL = 10;        // от подписи до следа
const SHIFTS = [0, -0.08, 0.08, -0.16, 0.16, -0.23, 0.23]; // места вдоль стрелки, которые пробуем
const FAN = 3, MANY = 7;      // веер: столько стрелок у одного счёта. Когда их совсем много, пишем только суммы

/** Подпись для каждой стрелки дела: строки текста и точка, где у них середина. */
export function placeLabels(links, nodes, { city, dated, center, width }) {
  const hot = links.filter(link => link.hot.length), when = dated ? clock : clockOrDate(hot), taken = nodes.flatMap(nodeBoxes);
  const labels = hot.map(link => {
    const [out, into] = ['from', 'to'].map(end => hot.filter(other => other[end] === link[end]).length);
    const lines = Math.max(out, into) >= MANY ? [money(total(link.hot))] : labelLines(link.hot, when, city);
    const spots = spotsFor(link.curve, lines, center, into >= FAN ? 0.3 : out >= FAN ? 0.7 : 0);
    return { key: link.key, lines, trail: pointsOn(link.curve), spots, best: null };
  });
  // Каждая подпись выбирает лучшее место среди остальных. Со второго раза она уже знает, где встали все
  for (let round = 0; round < 3; round++) {
    for (const label of labels) {
      const others = labels.filter(other => other !== label);
      const cost = spot => spot.cost
        + 4 * sum(taken.map(box => overlap(spot, box)))
        + 6 * sum(others.map(({ best }) => (best ? overlap(spot, best) : 0)))
        + 60 * sum(others.map(({ trail }) => trail.filter(point => inside(spot, point)).length))
        + 30 * label.trail.filter(point => inside(spot, point)).length
        + 90 * (Math.max(0, 4 - spot.left) + Math.max(0, spot.right - width + 4));
      label.best = label.spots.map(spot => [cost(spot), spot]).sort((a, b) => a[0] - b[0])[0][1];
    }
  }
  return new Map(labels.map(({ key, lines, best }) => [key, { ...best, lines }]));
}

/** Сумма, время и то, что важно для этой схемы: банкомат или город. */
function labelLines(rows, when, city) {
  const [row] = rows;
  if (rows.length > 1) return [money(total(rows)), transfers(rows.length)];
  return [money(row.amount), when(row.time), row.channel === 'atm' ? channelName('atm') : city ? row.city : ''].filter(Boolean);
}

/** Дело за один день: на стрелках хватает времени. Если оно тянулось дольше, пишем и число. */
function clockOrDate(links) {
  const days = new Set(links.flatMap(link => link.hot).map(row => day(row.time)));
  const short = time => new Date(time).toISOString().slice(5, 10).split('-').reverse().join('.');
  return time => (days.size > 1 ? `${short(time)}, ${clock(time)}` : clock(time));
}

/**
 * Места для подписи: над стрелкой (у кольца снаружи), под ней или прямо на следе.
 * В веере только на следе и ближе к отдельному счёту (fan), иначе непонятно, чья это сумма.
 */
function spotsFor(curve, lines, center, fan) {
  const w = Math.max(...lines.map(line => line.length)) * LETTER / 2, h = lines.length * LINE / 2, spots = [];
  for (const shift of SHIFTS) {
    const { x, y, angle } = pointAt(curve, (fan || 0.5) + shift), turn = angle * Math.PI / 180;
    let nx = Math.sin(turn), ny = -Math.cos(turn);
    if (center ? nx * (x - center.x) + ny * (y - center.y) < 0 : ny > 0) { nx = -nx; ny = -ny; }
    const distance = Math.abs(w * nx) + Math.abs(h * ny) + FROM_TRAIL;
    for (const [side, extra] of fan ? [[0, 0]] : [[1, 0], [-1, 25], [0, 60]]) {
      const cx = x + nx * distance * side, cy = y + ny * distance * side;
      spots.push({ x: cx, y: cy, left: cx - w, right: cx + w, top: cy - h, bottom: cy + h, cost: extra + Math.abs(shift) * 160 });
    }
  }
  return spots;
}

/** Что занял счёт: кружок, номер и роль под ним. */
function nodeBoxes({ x, y, r, id, place, role = '', dense, more, date }) {
  const box = (half, top, bottom) => ({ left: x - half, right: x + half, top: y + top, bottom: y + bottom });
  if (more) return [box(r, -r, r)];
  const main = place === 'main';
  return [
    box(r + 2, -r - 2, r + 2), box(id.length * 4.1, r + 2, r + 21),
    date && box(date.length * 3.8, -r - 24, -r - 6),
    main && !dense && box(role.length * 3.3, r + 21, r + 36),
  ].filter(Boolean);
}

const overlap = (a, b) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
    * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const inside = (box, point) => point.x > box.left && point.x < box.right && point.y > box.top && point.y < box.bottom;
const sum = list => list.reduce((all, value) => all + value, 0);
