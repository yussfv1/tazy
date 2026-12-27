// Куда поставить каждый счёт, как провести стрелки и где их подписать. Только числа, без страницы: это легко
// проверить тестом.
import { SIDE, SIZE, clamp, columns } from './columns.js';
import { connect, pointsOn } from './curve.js';
import { idHalf, labelWords, placeLabels, roleHalf } from './labels.js';
import { arrow } from './picture.js';

// от крайних кружков и стрелок до края. bare: если рядом с ними нет подписи
const EDGE = { top: 29, bottom: 47, bare: 14, text: 4 };
const FAN_TURN = 0.24; // угол между соседями одного счёта в кольце
const HEIGHT = { least: 380, most: 480 };        // для отчёта и тестов. На экране высоту знает доска

/** least: не ниже этого, чтобы граф занял доску. most: выше не хочется, поэтому длинные столбцы ставим теснее. */
export function layout(picture, width, { least = HEIGHT.least, most = HEIGHT.most } = {}) {
  const words = labelWords(picture);
  const { nodes: spots, width: total, center } = picture.shape === 'ring'
    ? ring(picture, width, most)
    : columns(picture, width, { words, most });
  const byId = new Map(spots.map(node => [node.id, node]));
  const keys = new Set(picture.links.map(({ key }) => key));
  const curves = picture.links.map(link => connect(byId.get(link.from), byId.get(link.to),
    link.hot.length && center ? { ...center, y: 0 } : null,
    spots, keys.has(arrow(link.to, link.from))));
  // стрелка в обход чужих счетов выходит за крайние кружки
  const bends = curves.flatMap(curve => pointsOn(curve).map(point => point.y));
  // у кольца суммы стоят снаружи, за стрелками
  const bare = node => node.aside && !center, bend = center ? EDGE.bottom : EDGE.bare;
  const middle = center && { ...center, y: 0 };
  const flat = picture.links.map((link, i) => ({
    ...link, curve: curves[i],
    // тут спрятаны и те, кто платил, и те, кому платили: стрелка соврала бы
    plain: [link.from, link.to].some(id => byId.get(id).place === 'outer'),
  }));
  const labels = placeLabels(flat, spots, { words, center: middle, width: total }), texts = [...labels.values()];
  const top = Math.min(
    ...texts.map(text => text.top - EDGE.text),
    ...spots.map(node => node.y - node.r - (bare(node) ? EDGE.bare : EDGE.top)),
    ...bends.map(y => y - bend));
  const bottom = Math.max(
    ...texts.map(text => text.bottom + EDGE.text),
    ...spots.map(node => node.y + node.r + (bare(node) ? EDGE.bare : EDGE.bottom)),
    ...bends.map(y => y + bend));
  const height = Math.max(least, bottom - top);
  const shift = -top + (height - (bottom - top)) / 2;
  const down = place => ({ ...place, y: place.y + shift });

  const lower = text => text && { ...text, y: text.y + shift, top: text.top + shift, bottom: text.bottom + shift };
  return {
    width: total, height, nodes: spots.map(down),
    links: flat.map(link => ({ ...link, curve: link.curve.map(down), label: lower(labels.get(link.key)) })),
  };
}

/**
 * Кольцо рисуем кольцом: сразу видно, что деньги вернулись. Если места по высоте мало, сплющиваем его. С соседями
 * не трогаем: им и так тесно.
 */
function ring({ nodes, route }, width, most) {
  const circle = [...new Set(route.map(row => row.from))], far = nodes.some(node => node.place !== 'main') ? 112 : 0;
  const wish = Math.min(170, 80 + circle.length * 22), free = (most - EDGE.top - EDGE.bottom) / 2 - SIZE.main.r;
  const radius = far ? wish : clamp(free, 54 + circle.length * 9, wish);
  // круг сплющиваем так, чтобы подписи не вышли за край
  const stretch = clamp((width / 2 - SIDE) / (radius + far), 1.05, 1.5);
  const total = Math.max(width, ((radius + far) * stretch + SIDE) * 2), center = { x: total / 2, stretch };
  const angle = id => (circle.indexOf(id) / circle.length) * Math.PI * 2 - Math.PI / 2;
  // соседей ставим веером напротив своего счёта, а если веера задели друг друга, раздвигаем
  const outer = circle.flatMap(id => nodes.filter(node => node.place !== 'main' && node.parent === id));
  const turns = apart(outer.map(node => {
    const family = outer.filter(other => other.parent === node.parent);
    return angle(node.parent) + (family.indexOf(node) - (family.length - 1) / 2) * FAN_TURN;
  }), Math.min(FAN_TURN, Math.PI * 2 / outer.length));
  const at = (turn, distance) => ({ x: center.x + Math.cos(turn) * distance * stretch, y: Math.sin(turn) * distance });

  // у боковых счетов номер пишем внутрь кольца: под ними проходит стрелка. room: сколько там места до середины
  const beside = id => Math.abs(Math.cos(angle(id))) > 0.5;
  const room = id => Math.abs(at(angle(id), radius).x - center.x) - SIZE.main.r - 12;
  const roomy = nodes.every(node => node.place !== 'main' || !beside(node.id)
    || idHalf(node) * 2 + roleHalf(node) < room(node.id));

  return {
    width: total, center,
    nodes: nodes.map(node => {
      if (node.place === 'main') {
        const turn = angle(node.id), side = beside(node.id);
        return {
          ...node, ...at(turn, radius), r: SIZE.main.r, aside: side ? -Math.sign(Math.cos(turn)) : 0, ring: true,
          dense: side || !roomy, // роль у всех одна и та же: если ей тесно, обойдёмся без неё
          over: side && idHalf(node) * 2 > room(node.id), // узкое кольцо: номера встретились бы, поднимаем их
        };
      }
      return { ...node, ...at(turns[outer.indexOf(node)], radius + far), r: SIZE.calm.r };
    }),
  };
}

/** Углы по кругу: кто стоит ближе gap, тех понемногу раздвигаем, пока всем не хватит места. */
function apart(turns, gap) {
  const places = [...turns], count = places.length;
  for (let round = 0; round < 200; round++) for (let i = 0; i < count; i++) {
    const next = (i + 1) % count, lack = gap - (places[next] + (next ? 0 : Math.PI * 2) - places[i]);
    if (lack > 0 && next !== i) { places[i] -= lack / 2; places[next] += lack / 2; }
  }
  return places;
}
