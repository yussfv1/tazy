// Рисует граф: кружки счетов, стрелки переводов и след там, где прошли подозрительные деньги.
import { clock, day, money, plural, transfers } from '../core/words.js';
import { levelOf } from '../core/score.js';
import { total } from '../core/ledger.js';
import { el } from '../ui/dom.js';
import { PURSE } from '../ui/purse.js';
import { curveLength, pointAt, pointsOn } from './curve.js';
import { LINE } from './labels.js';
import { HILLS } from './layout.js';

const PRINT_STEP = 17;
const MAX_ID = 12, TAIL = 6; // длинный номер на графе сокращаем до «…345678»
const HALO = 5, ID = 17, ROLE = 32; // от края кружка: рамка выбранного, строка с номером, строка с ролью

const shortId = id => (id.length > MAX_ID ? `…${id.slice(-TAIL)}` : id);

/** Нажать можно мышью, а можно клавишами Enter и пробел. В отчёте нажимать нечего. */
const pressable = (label, press) => press && ({
  tabindex: 0, role: 'button', 'aria-label': label, onclick: press,
  onkeydown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); press(); } },
});

let drawings = 0;

/**
 * onPick({ type, id }) вызываем, когда человек нажал на счёт или на стрелку.
 * paper: рисунок для отчёта. Без холмов, обрезан по краям, нажимать нельзя.
 */
export function drawGraph(scene, { selected, focus, onPick, paper = false }) {
  const order = numberHops(scene.links), number = ++drawings; // в отчёте графов несколько, и у каждого свои наконечники стрелок
  const parts = { nodes: new Map(), links: new Map() };

  const links = [...scene.links].sort((a, b) => a.hot.length - b.hot.length).map(link => { // подозрительные поверх обычных
    const node = drawLink(link, { step: order.get(link.key), number, onPick, selected });
    parts.links.set(link.key, node);
    return node;
  });
  const nodes = scene.nodes.map(node => {
    const drawn = node.more ? drawMore(node, onPick) : drawNode(node, { selected, focus, onPick });
    parts.nodes.set(node.id, drawn);
    return drawn;
  });

  const frame = crop(scene), { top, height } = paper ? frame : { top: 0, height: scene.height };
  const svg = el('svg.graph', { viewBox: `0 ${top} ${scene.width} ${height}`, width: scene.width, height, role: paper ? 'img' : 'group', 'aria-label': 'Граф переводов' },
    el('defs', null, ['calm', 'hot', 'usual', 'alarm', 'guess'].map(kind => arrow(kind, number))),
    !paper && hills(scene.width),
    el('g', null, links), el('g', null, nodes));
  return { svg, parts, frame };
}

/** Самое верхнее и самое нижнее, что есть на рисунке. */
function crop({ nodes, links }) {
  const curves = links.flatMap(link => pointsOn(link.curve).map(point => point.y)), labels = links.map(link => link.label).filter(Boolean);
  const top = Math.min(...nodes.map(node => node.y - node.r - (node.date ? 24 : 0)), ...curves, ...labels.map(label => label.top));
  const bottom = Math.max(...nodes.map(node => node.y + node.r + (node.place === 'main' ? 38 : 22)), ...curves, ...labels.map(label => label.bottom));
  return { top: Math.floor(top - 8), height: Math.ceil(bottom - top + 16) };
}

const arrow = (kind, number) => el(`marker.arrow-${kind}`, { id: `arrow-${kind}-${number}`, viewBox: '0 0 10 10', refX: 6, refY: 5, markerWidth: 10, markerHeight: 10, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' },
  el('path', { d: 'M0 0.6L9.4 5L0 9.4L2.4 5Z' }));

/** Снежные холмы сверху: граф стоит на том же поле, что и первый экран. */
/** Холмы заходят за края рисунка: если граф уменьшили, по бокам не останется пустых мест. */
function hills(width) {
  const from = -Math.ceil(width / 80) * 20, to = width - from;
  const ridge = (base, height, length, shift) => {
    let d = `M${from} ${HILLS + 14}`;
    for (let x = from; x <= to; x += 20) d += `L${x} ${(base - height * (0.5 + 0.5 * Math.sin(x / length + shift)) - height * 0.3 * Math.sin(x / length * 2.3)).toFixed(1)}`;
    return `${d}V${HILLS + 14}Z`;
  };
  return el('g.hills', null,
    el('rect.sky', { x: from, width: to - from, height: HILLS + 12 }),
    el('path.far', { d: ridge(HILLS - 18, 34, 118, 0.6) }),
    el('path.near', { d: ridge(HILLS - 6, 20, 165, 2.4) }),
    el('path.snow', { d: ridge(HILLS + 4, 9, 230, 4) }));
}

/** Номер шага у каждой подозрительной стрелки, по времени. */
function numberHops(links) {
  const hot = links.filter(link => link.hot.length && !link.guess).sort((a, b) => a.hot[0].time - b.hot[0].time);
  return new Map(hot.map((link, i) => [link.key, i + 1]));
}

const path = ([p0, c0, c1, p1]) => `M${xy(p0)}C${xy(c0)} ${xy(c1)} ${xy(p1)}`;
const xy = ({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`;

function drawLink(link, { step, number, onPick, selected }) {
  const hot = link.hot.length > 0, kind = link.guess ? 'guess' : link.usual ? 'usual' : hot ? 'hot' : link.alarm ? 'alarm' : 'calm', d = path(link.curve);
  const chosen = selected?.type === 'row' && link.rows.some(row => row.id === selected.id);
  const [main] = [...(hot ? link.hot : link.rows)].sort((a, b) => b.risk.score - a.risk.score);
  const pick = onPick && (() => onPick(link.guess ? { type: 'wallet', id: link.to } : link.hot.length > 1 ? { type: 'account', id: link.to } : { type: 'row', id: main.id }));
  const label = main && linkTitle(link, step), marker = `url(#arrow-${kind}-${number})`;
  return el('g', { class: `link ${kind}${chosen ? ' chosen' : ''}`, ...(kind === 'calm' ? { onclick: main && pick } : pressable(label, pick)) },
    label && el('title', null, label),
    el('path.wide', { d }),
    el('path.line', { d, 'marker-end': link.plain ? null : marker, 'marker-start': link.both ? marker : null }),
    hot && pawPrints(link.curve), hot && drawLabel(link.label));
}

function linkTitle(link, step) {
  const rows = link.hot.length ? link.hot : link.rows;
  const what = rows.length === 1 ? `${money(rows[0].amount)}, ${day(rows[0].time)} в ${clock(rows[0].time)}` : `${transfers(rows.length)}, вместе ${money(total(rows))}`;
  if (link.guess) return `Похоже, деньги ушли на кошелёк ${link.to}: ${what}`;
  return `${step ? `Шаг ${step}. ` : ''}${link.alarm && !link.hot.length ? 'Подозрительный перевод из другого дела. ' : ''}${link.from} ${link.both ? '⇄' : '→'} ${link.to}: ${what}`;
}

/** Лисьи следы вдоль стрелки: левая лапа, правая лапа. */
function pawPrints(curve) {
  const count = Math.max(2, Math.floor((curveLength(curve) - 14) / PRINT_STEP));
  const prints = [];
  for (let i = 0; i < count; i++) {
    const { x, y, angle } = pointAt(curve, (i + 0.4) / (count + 0.5));
    prints.push(el('path', { d: PRINT, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(0)}) translate(0 ${i % 2 ? 4.2 : -4.2})` }));
  }
  return el('g.prints', null, prints);
}
const PRINT = 'M-3.300 0a2.500 2.300 0 1 0 5 0a2.500 2.300 0 1 0-5 0M1.500-3.200a1.150 1.050 0 1 0 2.300 0a1.150 1.050 0 1 0-2.300 0M3-.9a1.150 1.050 0 1 0 2.300 0a1.150 1.050 0 1 0-2.300 0M3 1.100a1.150 1.050 0 1 0 2.300 0a1.150 1.050 0 1 0-2.300 0M1.500 3.200a1.150 1.050 0 1 0 2.300 0a1.150 1.050 0 1 0-2.300 0';

const drawLabel = ({ lines, x, y }) => el('text', { class: 'link-label', 'text-anchor': 'middle' },
  lines.map((line, i) => el(i ? 'tspan.when' : 'tspan.sum', { x: x.toFixed(1), y: (y + (i - (lines.length - 1) / 2) * LINE + 5).toFixed(1) }, line)));

function drawNode(node, { selected, focus, onPick }) {
  if (node.wallet) return drawWallet(node, selected?.type === 'wallet' && selected.id === node.id, onPick);
  const { account } = node, { score } = account.risk, level = levelOf(score);
  const chosen = selected?.type === 'account' && selected.id === node.id;
  const main = node.place === 'main', centre = focus?.type === 'account' && focus.id === node.id;
  return el('g', {
    class: `node ${level.id}${main ? ' main' : ''}${chosen ? ' chosen' : ''}${centre ? ' centre' : ''}`,
    transform: `translate(${node.x.toFixed(1)} ${node.y.toFixed(1)})`,
    ...pressable(`Счёт ${node.id}, ${node.role}, риск ${score} из 100`, onPick && (() => onPick({ type: 'account', id: node.id }))),
  },
    el('title', null, `${node.id}: ${account.risk.reasons[0].text}`),
    node.date && el('text.date', { y: -node.r - 11 }, node.date),
    (chosen || centre) && el('circle.halo', { r: node.r + HALO }),
    el('circle.body', { r: node.r }),
    el('text.score', { y: node.r > 20 ? 6 : 4.5 }, String(score)),
    el('text.id', { y: node.r + ID }, shortId(node.id)),
    main && !node.dense && el('text.role', { y: node.r + ROLE }, node.role));
}

/** Кошелёк не круглый и без оценки: он из другого файла, и риска у него нет. */
function drawWallet({ id, x, y, r }, chosen, onPick) {
  return el('g', { class: `node wallet main${chosen ? ' chosen' : ''}`, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`, ...pressable(`Кошелёк ${id}`, onPick && (() => onPick({ type: 'wallet', id }))) },
    el('title', null, `Кошелёк ${id}: сошлись сумма и время`),
    chosen && el('rect.halo', { x: -r - HALO, y: -r - HALO, width: (r + HALO) * 2, height: (r + HALO) * 2, rx: 13 }),
    el('rect.body', { x: -r, y: -r, width: r * 2, height: r * 2, rx: 9 }),
    el('path.purse-icon', { d: PURSE, transform: 'scale(1.45)' }),
    el('text.id', { y: r + ID }, shortId(id)), el('text.role', { y: r + ROLE }, 'кошелёк'));
}

/** Кружок «ещё столько-то». Если среди спрятанных есть опасные счета, он красный. */
function drawMore({ x, y, r, count, high, parent, place, side }, onPick) {
  const whose = place === 'outer' ? 'с ним связаны' : side < 0 ? 'они платили ему' : 'он платил им';
  const text = `У ${parent} есть ещё ${plural(count, 'счёт', 'счёта', 'счетов')}, ${whose}${high ? `. С высоким риском: ${high}` : ''}`;
  return el('g', { class: `node more${high ? ' alarm' : ''}`, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`, ...pressable(text, onPick && (() => onPick({ type: 'account', id: parent }))) },
    el('title', null, text), el('circle.body', { r }), el('text.score', { y: 4.5 }, `+${count}`));
}
