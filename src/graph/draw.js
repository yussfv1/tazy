// Рисует граф: кружки счетов и стрелки переводов. Красным то, что подозрительно.
import { clock, day, money, plural, transfers } from '../core/words.js';
import { levelOf } from '../core/score.js';
import { total } from '../core/ledger.js';
import { el } from '../ui/dom.js';
import { curveLength, pointAt, pointsOn } from './curve.js';
import { ABOVE, BELOW, LINE, OVER, shortId } from './labels.js';
import { FACES } from './faces.js';
import { PAW } from './paw.js';

const PRINT_STEP = 17;
// от края кружка: рамка выбранного и строка с номером. Роль ещё ниже, а оценка на кружке сдвигает обе строки
const HALO = 6, ID = 18, ROLE = 16, MARK = 7;
const LAST = new Set(['конец следа', 'получатель']); // если след кончился снятием денег, так и пишем

/** Нажать можно мышью, а можно клавишами Enter и пробел. В отчёте нажимать нечего. */
const pressable = (label, press) => press && ({
  tabindex: 0, role: 'button', 'aria-label': label, onclick: press,
  onkeydown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); press(); } },
});

let drawings = 0;

/**
 * onPick({ type, id }) вызываем, когда человек нажал на счёт или на стрелку.
 * paper: рисунок для отчёта. Обрезан по краям, нажимать нельзя.
 */
export function drawGraph(scene, { selected, focus, onPick, paper = false }) {
  // в отчёте графов несколько, и у каждого свои наконечники стрелок
  const order = numberHops(scene.links), number = ++drawings;
  const parts = { nodes: new Map(), links: new Map() };
  const cash = new Set(scene.links.filter(link => link.hot.some(row => row.channel === 'atm')).map(link => link.to));

  // подозрительные поверх обычных
  const links = [...scene.links].sort((a, b) => a.hot.length - b.hot.length).map(link => {
    const node = drawLink(link, { step: order.get(link.key), number, onPick, selected });
    parts.links.set(link.key, node);
    return node;
  });
  const nodes = scene.nodes.map(node => {
    const drawn = node.more
      ? drawMore(node, onPick)
      : drawNode(node, { selected, focus, onPick, cash: cash.has(node.id) });
    parts.nodes.set(node.id, drawn);
    return drawn;
  });

  const frame = crop(scene), { top, height } = paper ? frame : { top: 0, height: scene.height };
  const svg = el('svg.graph',
    {
      viewBox: `0 ${top} ${scene.width} ${height}`, width: scene.width, height, role: paper ? 'img' : 'group',
      'aria-label': 'Граф переводов',
    },
    el('defs', null, ['calm', 'hot', 'usual', 'alarm', 'guess'].map(kind => arrow(kind, number))),
    el('g', null, links), el('g', null, nodes));
  return { svg, parts, frame };
}

/** Самое верхнее и самое нижнее, что есть на рисунке. */
function crop({ nodes, links }) {
  const curves = links.flatMap(link => pointsOn(link.curve).map(point => point.y));
  const labels = links.map(link => link.label).filter(Boolean);
  const top = Math.min(
    ...nodes.map(node => node.y - node.r - (node.date ? 24 : 0)),
    ...curves,
    ...labels.map(label => label.top));
  const bottom = Math.max(
    ...nodes.map(node => node.y + node.r + (node.aside ? 12 : node.place === 'main' ? 46 : 24)),
    ...curves,
    ...labels.map(label => label.bottom));
  return { top: Math.floor(top - 10), height: Math.ceil(bottom - top + 20) };
}

const arrow = (kind, number) => el(`marker.arrow-${kind}`,
  {
    id: `arrow-${kind}-${number}`, viewBox: '0 0 10 12', refX: 8.6, refY: 6, markerWidth: 10, markerHeight: 12,
    markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse',
  },
  el('path', { d: 'M2 1.500L8.600 6L2 10.500' }));

/** Номер шага у каждой подозрительной стрелки, по времени. */
function numberHops(links) {
  const hot = links.filter(link => link.hot.length && !link.guess).sort((a, b) => a.hot[0].time - b.hot[0].time);
  return new Map(hot.map((link, i) => [link.key, i + 1]));
}

const path = ([p0, c0, c1, p1]) => `M${xy(p0)}C${xy(c0)} ${xy(c1)} ${xy(p1)}`;
const xy = ({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`;

function drawLink(link, { step, number, onPick, selected }) {
  const hot = link.hot.length > 0;
  const kind = link.guess ? 'guess' : link.usual ? 'usual' : hot ? 'hot' : link.alarm ? 'alarm' : 'calm';
  const d = path(link.curve);
  const chosen = selected?.type === 'row' && link.rows.some(row => row.id === selected.id);
  const [main] = [...(hot ? link.hot : link.rows)].sort((a, b) => b.risk.score - a.risk.score);
  const pick = onPick
    && (() => onPick(
      link.guess
        ? { type: 'wallet', id: link.to }
        : link.hot.length > 1
        ? { type: 'account', id: link.to }
        : { type: 'row', id: main.id }));
  const label = main && linkTitle(link, step), marker = `url(#arrow-${kind}-${number})`;
  return el('g',
    {
      class: `link ${kind}${chosen ? ' chosen' : ''}`,
      ...(kind === 'calm' ? { onclick: main && pick } : pressable(label, pick)),
    },
    label && el('title', null, label),
    el('path.wide', { d }),
    el('path.line', { d, 'marker-end': link.plain ? null : marker, 'marker-start': link.both ? marker : null }),
    hot && onPick && pawPrints(link.curve), link.label && drawLabel(link.label));
}

function linkTitle(link, step) {
  const rows = link.hot.length ? link.hot : link.rows;
  const what = rows.length === 1
    ? `${money(rows[0].amount)}, ${day(rows[0].time)} в ${clock(rows[0].time)}`
    : `${transfers(rows.length)}, вместе ${money(total(rows))}`;
  if (link.guess) return `Похоже, деньги ушли на кошелёк ${link.to}: ${what}`;
  const other = link.alarm && !link.hot.length ? 'Подозрительный перевод из другого дела. ' : '';
  return `${step ? `Шаг ${step}. ` : ''}${other}${link.from} ${link.both ? '⇄' : '→'} ${link.to}: ${what}`;
}

/** Следы вдоль стрелки: левая лапа, правая лапа. Их не видно, пока там не пробежал пёс. */
function pawPrints(curve) {
  const count = Math.max(2, Math.floor((curveLength(curve) - 10) / PRINT_STEP));
  return el('g.prints', { 'aria-hidden': 'true' }, Array.from({ length: count }, (_, i) => {
    const { x, y, angle } = pointAt(curve, (i + 0.5) / count);
    return el('path', {
      d: PAW,
      transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(0)}) translate(0 ${i % 2 ? 4.6 : -4.6})`,
    });
  }));
}

/** Сумма, под ней время. Если счёт подписан сбоку (beside), то всё в одну строку под его номером. */
const drawLabel = ({ lines, x, y, split, beside }) => (
  beside
    ? inLine(beside, { class: 'link-label beside', x: x.toFixed(1), y: y.toFixed(1) }, {
      sum: lines[0], when: lines.slice(1).join(', '),
    })
  : el('text', { class: 'link-label', 'text-anchor': 'middle' }, lines.map((line, i) => el(i ? 'tspan.when' : 'tspan.sum', {
  x: x.toFixed(1),
  y: (split ? (i ? y + BELOW + (i - 1) * LINE : y - ABOVE) : y + (i - (lines.length - 1) / 2) * LINE + 5).toFixed(1),
}, line))));

/**
 * Слова в строку, первое всегда ближе к кружку. side: с какой стороны от него стоит строка, words: { класс:
 * текст }.
 */
function inLine(side, props, words) {
  const list = Object.entries(words).filter(([, text]) => text);
  return el('text',
    { ...props, 'text-anchor': side > 0 ? 'start' : 'end' },
    (side > 0 ? list : list.reverse()).map(([name, text], i) => el(`tspan.${name}`, { dx: i ? 7 : null }, text)));
}

function drawNode(node, { selected, focus, onPick, cash }) {
  if (node.wallet) return drawWallet(node, selected?.type === 'wallet' && selected.id === node.id, onPick);
  const { account, r } = node;
  const { score } = account.risk;
  const level = levelOf(score);
  const big = r > 20;
  const role = cash && LAST.has(node.role) ? 'банкомат' : node.role;
  const chosen = selected?.type === 'account' && selected.id === node.id;
  const main = node.place === 'main', centre = focus?.type === 'account' && focus.id === node.id;
  return el('g', {
    class: `node ${level.id}${main ? ' main' : ''}${chosen ? ' chosen' : ''}${centre ? ' centre' : ''}`,
    'data-id': node.id,
    transform: `translate(${node.x.toFixed(1)} ${node.y.toFixed(1)})`,
    ...pressable(
      `Счёт ${node.id}, ${role}, риск ${score} из 100`,
      onPick && (() => onPick({ type: 'account', id: node.id }))),
  },
    el('title', null, `${node.id}: ${account.risk.reasons[0].text}`),
    node.date && el('text.date', { x: 10, y: -r - 13 }, node.date),
    chosen && el('circle.halo', { r: r + HALO }),
    el('circle.body', { r }),
    big
      ? [
        el('path.face', {
          d: FACES[cash ? 'cash' : account.shop ? 'shop' : 'person'], transform: `scale(${(r / 25).toFixed(2)})`,
        }),
        mark(score, r),
      ]
      : el('text.number', { y: 4.5 }, String(score)),
    caption(node, main && !node.dense && role, big ? MARK : 0));
}

/** Номер счёта и его роль. Обычно они под кружком, в тесном столбце сбоку от него, а в узком кольце над ним. */
function caption({ id, r, aside, over, place, ring }, role, lower) {
  const second = place === 'main' && !ring; // под номером стоит сумма, см. labels.js
  if (!aside)
    return [
      el('text.id', { y: r + ID + lower }, shortId(id)), role && el('text.role', { y: r + ID + lower + ROLE }, role),
    ];
  if (over) return inLine(aside, { class: 'caption', x: -aside * OVER.x, y: -r - OVER.y }, { id: shortId(id) });
  return inLine(aside, { class: 'caption', x: aside * (r + 9), y: second ? -3 : 5 }, { id: shortId(id), role });
}

/** Оценка счёта на нижнем краю кружка: по бокам от него суммы, сверху бежит пёс. */
const mark = (score, r) => el('g.mark', { transform: `translate(0 ${r.toFixed(1)})` },
  el('rect', { x: -13, y: -9, width: 26, height: 18, rx: 9 }), el('text', { y: 4.4 }, String(score)));

/** Кошелёк не круглый и без оценки: он из другого файла, и риска у него нет. */
function drawWallet(node, chosen, onPick) {
  const { id, x, y, r } = node;
  return el('g',
    {
      class: `node wallet main${chosen ? ' chosen' : ''}`,
      'data-id': id,
      transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`,
      ...pressable(`Кошелёк ${id}`, onPick && (() => onPick({ type: 'wallet', id }))),
    },
    el('title', null, `Кошелёк ${id}: сошлись сумма и время`),
    chosen && el('rect.halo', { x: -r - HALO, y: -r - HALO, width: (r + HALO) * 2, height: (r + HALO) * 2, rx: 14 }),
    el('rect.body', { x: -r, y: -r, width: r * 2, height: r * 2, rx: 9 }), el('path.face', { d: FACES.wallet }),
    caption(node, 'кошелёк', 0));
}

/** Кружок «ещё столько-то». Если среди спрятанных есть опасные счета, он красный. */
function drawMore({ x, y, r, count, high, parent, place, side }, onPick) {
  const whose = place === 'outer' ? 'с ним связаны' : side < 0 ? 'они платили ему' : 'он платил им';
  const text = `У ${parent} есть ещё ${plural(count, 'счёт', 'счёта', 'счетов')}, ${whose}${high ? `. С высоким риском: ${high}` : ''}`;
  return el('g',
    {
      class: `node more${high ? ' alarm' : ''}`,
      transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`,
      ...pressable(text, onPick && (() => onPick({ type: 'account', id: parent }))),
    },
    el('title', null, text), el('circle.body', { r }), el('text.number', { y: 4.5 }, `+${count}`));
}
