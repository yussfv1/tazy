// Рисует граф: кружки счетов, стрелки переводов и лисий след там, где прошли подозрительные деньги.
import { clock, day, money, transfers } from '../core/words.js';
import { levelOf } from '../core/score.js';
import { total } from '../core/ledger.js';
import { el } from '../ui/dom.js';
import { HILLS, curveLength, pointAt } from './layout.js';

const PRINT_STEP = 17;

/** onPick({ type, id }) вызываем, когда человек нажал на счёт или на стрелку. */
export function drawGraph(scene, { selected, focus, onPick }) {
  const order = numberHops(scene.links);
  const parts = { nodes: new Map(), links: new Map() };

  const links = [...scene.links].sort((a, b) => a.hot.length - b.hot.length).map(link => { // подозрительные поверх обычных
    const node = drawLink(link, order.get(link.key), onPick, selected);
    parts.links.set(link.key, node);
    return node;
  });
  const nodes = scene.nodes.map(node => {
    const drawn = node.more ? drawMore(node, onPick) : drawNode(node, { selected, focus, onPick });
    parts.nodes.set(node.id, drawn);
    return drawn;
  });

  const svg = el('svg.graph', { viewBox: `0 0 ${scene.width} ${scene.height}`, width: scene.width, height: scene.height, role: 'group', 'aria-label': 'Граф переводов' },
    el('defs', null, arrow('arrow-calm'), arrow('arrow-hot')),
    hills(scene.width),
    el('g', null, links), el('g', null, nodes));
  return { svg, parts };
}

const arrow = id => el('marker', { id, viewBox: '0 0 10 10', refX: 6, refY: 5, markerWidth: 10, markerHeight: 10, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' },
  el('path', { d: 'M0 0.6L9.4 5L0 9.4L2.4 5Z' }));

/** Снежные холмы сверху: граф стоит на том же поле, что и первый экран. */
function hills(width) {
  const ridge = (base, height, length, shift) => {
    let d = `M0 ${HILLS + 14}`;
    for (let x = 0; x <= width + 20; x += 20) d += `L${x} ${(base - height * (0.5 + 0.5 * Math.sin(x / length + shift)) - height * 0.3 * Math.sin(x / length * 2.3)).toFixed(1)}`;
    return `${d}V${HILLS + 14}Z`;
  };
  return el('g.hills', null,
    el('rect.sky', { width, height: HILLS + 12 }),
    el('path.far', { d: ridge(HILLS - 18, 34, 118, 0.6) }),
    el('path.near', { d: ridge(HILLS - 6, 20, 165, 2.4) }),
    el('path.snow', { d: ridge(HILLS + 4, 9, 230, 4) }));
}

/** Номер шага у каждой подозрительной стрелки, по времени. */
function numberHops(links) {
  const hot = links.filter(link => link.hot.length).sort((a, b) => a.hot[0].time - b.hot[0].time);
  return new Map(hot.map((link, i) => [link.key, i + 1]));
}

const path = ([p0, c0, c1, p1]) => `M${xy(p0)}C${xy(c0)} ${xy(c1)} ${xy(p1)}`;
const xy = ({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`;

function drawLink(link, step, onPick, selected) {
  const hot = link.hot.length > 0, d = path(link.curve);
  const chosen = selected?.type === 'row' && link.rows.some(row => row.id === selected.id);
  const pick = () => onPick(link.hot.length === 1 || link.rows.length === 1 ? { type: 'row', id: (link.hot[0] ?? link.rows[0]).id } : { type: 'account', id: link.to });
  return el('g', { class: `link ${hot ? 'hot' : 'calm'}${chosen ? ' chosen' : ''}`, onclick: link.rows.length ? pick : null },
    link.rows.length > 0 && el('title', null, linkTitle(link, step)),
    el('path.wide', { d }),
    el('path.line', { d, 'marker-end': `url(#${hot ? 'arrow-hot' : 'arrow-calm'})`, 'marker-start': link.both ? 'url(#arrow-calm)' : null }),
    hot && pawPrints(link.curve), hot && drawLabel(link));
}

function linkTitle(link, step) {
  const rows = link.hot.length ? link.hot : link.rows;
  const what = rows.length === 1 ? `${money(rows[0].amount)}, ${day(rows[0].time)} в ${clock(rows[0].time)}` : `${transfers(rows.length)}, вместе ${money(total(rows))}`;
  return `${step ? `Шаг ${step}. ` : ''}${link.from} ${link.both ? '⇄' : '→'} ${link.to}: ${what}`;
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

function drawLabel({ hot, label }) {
  const first = hot.length === 1 ? money(hot[0].amount) : money(total(hot));
  const second = hot.length === 1 ? clock(hot[0].time) : transfers(hot.length);
  const x = label.x.toFixed(1), y = label.y.toFixed(1);
  if (label.lines === 2) return el('text', { class: 'link-label', 'text-anchor': 'middle' }, el('tspan.sum', { x, y: label.y - 17 }, first), el('tspan.when', { x, y }, second));
  return el('text', { class: 'link-label', x, y, 'text-anchor': label.anchor }, el('tspan.sum', null, first), !label.short && el('tspan.when', { dx: 7 }, second));
}

function drawNode(node, { selected, focus, onPick }) {
  const { account } = node, { score } = account.risk, level = levelOf(score);
  const chosen = selected?.type === 'account' && selected.id === node.id;
  const main = node.place === 'main', centre = focus?.type === 'account' && focus.id === node.id;
  const pick = () => onPick({ type: 'account', id: node.id });
  return el('g', {
    class: `node ${level.id}${main ? ' main' : ''}${chosen ? ' chosen' : ''}${centre ? ' centre' : ''}`, transform: `translate(${node.x.toFixed(1)} ${node.y.toFixed(1)})`,
    tabindex: 0, role: 'button', 'aria-label': `Счёт ${node.id}, ${node.role}, риск ${score} из 100`,
    onclick: pick, onkeydown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(); } },
  },
    el('title', null, `${node.id}: ${account.risk.reasons[0].text}`),
    (chosen || centre) && el('circle.halo', { r: node.r + 6 }),
    el('circle.body', { r: node.r }),
    el('text.score', { y: node.r > 20 ? 6 : 4.5 }, String(score)),
    el('text.id', { y: node.r + 15 }, node.id),
    main && !node.dense && el('text.role', { y: node.r + 30 }, node.role));
}

function drawMore(node, onPick) {
  return el('g', { class: 'node more', transform: `translate(${node.x.toFixed(1)} ${node.y.toFixed(1)})`, onclick: () => onPick({ type: 'account', id: node.parent }) },
    el('title', null, `Ещё ${node.count} спокойных счетов, вместе ${money(node.amount)}`),
    el('circle.body', { r: node.r }), el('text.score', { y: 4.5 }, `+${node.count}`));
}
