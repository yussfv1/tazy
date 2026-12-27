// Куда поставить каждый счёт, как провести стрелки и где их подписать. Только числа, без страницы: это легко проверить тестом.
import { connect } from './curve.js';
import { placeLabels } from './labels.js';

export const HILLS = 78;               // полоса холмов над графом
const MARGIN = { side: 56, top: HILLS + 56, bottom: 64 };
const STEP = { min: 118, max: 290 };   // расстояние между столбцами
const WALLET = 60;                     // к кошельку сходится много стрелок, поэтому он стоит дальше
const DATE = 16;                       // место для даты над началом следа
const MIN_HEIGHT = 380;
const SIZE = {                         // радиус кружка и место по высоте
  main: { r: 25, gap: 100 },
  dense: { r: 17, gap: 56 },           // когда в столбце много счетов
  calm: { r: 16, gap: 58 },
};
const NEAR = { above: -96, below: 122, outer: 96, spread: 48, stagger: 28 }; // соседи рядом со своим счётом

export function layout(picture, width) {
  const { nodes: spots, width: total, center } = picture.shape === 'ring' ? ring(picture, width) : columns(picture, width);
  const top = Math.min(...spots.map(node => node.y - node.r)) - MARGIN.top + SIZE.main.r;
  const bottom = Math.max(...spots.map(node => node.y + node.r)) + MARGIN.bottom - SIZE.main.r;
  const height = Math.max(MIN_HEIGHT, bottom - top), shift = -top + (height - (bottom - top)) / 2.6;

  const nodes = spots.map(node => ({ ...node, y: node.y + shift }));
  const byId = new Map(nodes.map(node => [node.id, node]));
  const middle = center && { ...center, y: shift };
  const links = picture.links.map(link => ({
    ...link, curve: connect(byId.get(link.from), byId.get(link.to), link.hot.length ? middle : null, nodes),
    plain: [link.from, link.to].some(id => byId.get(id).place === 'outer'), // тут спрятаны и те, кто платил, и те, кому платили: стрелка соврала бы
  }));
  const labels = placeLabels(links, nodes, { city: picture.city, dated: picture.dated, center: middle, width: total });
  return { width: total, height, nodes, links: links.map(link => ({ ...link, label: labels.get(link.key) })) };
}

/** Столбцы слева направо: один столбец это один шаг денег. */
function columns({ nodes, links }, width) {
  const inColumn = nodes.filter(node => node.place === 'main' || node.place === 'calm');
  const layers = [...new Set(inColumn.map(node => node.layer))].sort((a, b) => a - b);
  const has = place => nodes.some(node => node.place === place);
  const side = MARGIN.side + (has('outer') ? NEAR.outer : has('above') || has('below') ? NEAR.spread - 6 : 0);
  const far = nodes.some(node => node.wallet && links.filter(link => link.to === node.id).length > 1) ? WALLET : 0;
  const step = clamp((width - side * 2 - far) / Math.max(1, layers.length - 1), STEP.min, STEP.max);
  const total = Math.max(width, step * (layers.length - 1) + far + side * 2);
  const left = (total - step * (layers.length - 1) - far) / 2, date = nodes.some(node => node.date) ? DATE : 0;
  const placed = new Map();

  // Сначала середина, потом края: тогда к каждому столбцу уже известно, где стоят его соседи
  for (const layer of [...layers].sort((a, b) => Math.abs(a) - Math.abs(b))) {
    const list = order(inColumn.filter(node => node.layer === layer), node => {
      const known = links.map(link => (link.from === node.id ? link.to : link.to === node.id ? link.from : null)).filter(id => placed.has(id));
      return average(known.map(id => placed.get(id).y));
    });
    const dense = list.filter(node => node.place === 'main').length > 7;
    const sizes = list.map(node => (node.place === 'calm' ? SIZE.calm : dense ? SIZE.dense : { r: SIZE.main.r, gap: SIZE.main.gap + date }));
    let y = -sizes.reduce((sum, size) => sum + size.gap, 0) / 2;
    list.forEach((node, i) => {
      y += sizes[i].gap / 2;
      placed.set(node.id, { ...node, dense, r: sizes[i].r, x: left + (layer - layers[0]) * step + (node.wallet ? far : 0), y });
      y += sizes[i].gap / 2;
    });
  }

  for (const node of nodes) {
    if (placed.has(node.id)) continue;
    const parent = placed.get(node.parent), family = nodes.filter(other => other.parent === node.parent && other.place === node.place);
    const i = family.indexOf(node), offset = (i - (family.length - 1) / 2) * NEAR.spread;
    const far = i % 2 ? NEAR.stagger : 0; // через одного ставим дальше, чтобы номера не слиплись
    placed.set(node.id, node.place === 'outer'
      ? { ...node, r: SIZE.calm.r, x: parent.x + node.side * NEAR.outer, y: parent.y }
      : { ...node, r: SIZE.calm.r, x: parent.x + offset, y: parent.y + NEAR[node.place] + (node.place === 'above' ? -far : far) });
  }
  return { nodes: [...placed.values()], width: total };
}

/** Счета из дела в середине столбца, спокойные поровну сверху и снизу. На втором шаге все стоят напротив своего соседа. */
function order(list, near) {
  if (Math.abs(list[0].layer) > 1) return [...list].sort((a, b) => near(a) - near(b));
  const main = list.filter(node => node.place === 'main').sort((a, b) => near(a) - near(b));
  const calm = list.filter(node => node.place === 'calm'), half = calm.length >> 1;
  return [...calm.slice(0, half), ...main, ...calm.slice(half)];
}

/** Кольцо рисуем кольцом: сразу видно, что деньги вернулись. */
function ring({ nodes, route }, width) {
  const circle = [...new Set(route.map(row => row.from))];
  const radius = Math.min(170, 80 + circle.length * 22), far = nodes.some(node => node.place !== 'main') ? 112 : 0;
  const stretch = clamp((width / 2 - MARGIN.side) / (radius + far), 1.05, 1.5); // круг сплющиваем так, чтобы подписи не вышли за край
  const total = Math.max(width, ((radius + far) * stretch + MARGIN.side) * 2), center = { x: total / 2, stretch };
  const angle = id => (circle.indexOf(id) / circle.length) * Math.PI * 2 - Math.PI / 2;
  const at = (turn, distance) => ({ x: center.x + Math.cos(turn) * distance * stretch, y: Math.sin(turn) * distance });

  return {
    width: total, center,
    nodes: nodes.map(node => {
      if (node.place === 'main') return { ...node, ...at(angle(node.id), radius), r: SIZE.main.r };
      const family = nodes.filter(other => other.parent === node.parent), i = family.indexOf(node);
      return { ...node, ...at(angle(node.parent) + (i - (family.length - 1) / 2) * 0.24, radius + far), r: SIZE.calm.r };
    }),
  };
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const average = list => (list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : 0);
