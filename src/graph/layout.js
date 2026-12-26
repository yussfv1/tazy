// Куда поставить каждый счёт и как провести стрелки. Только числа, без страницы: это легко проверить тестом.

const MARGIN = { side: 84, top: 62, bottom: 74 };
const STEP = { min: 150, max: 250 };   // расстояние между столбцами
const MIN_HEIGHT = 400;
export const RADIUS = { main: 24, dense: 17, side: 16, more: 15 };

export function layout(picture, width) {
  const spots = picture.shape === 'ring' ? ring(picture, width) : columns(picture, width);
  const nodes = spots.nodes.map(node => ({ ...node, y: node.y + spots.shift }));
  const byId = new Map(nodes.map(node => [node.id, node]));

  const links = picture.links.map(link => {
    const curve = connect(byId.get(link.from), byId.get(link.to), { nodes, center: spots.center && { ...spots.center, y: spots.center.y + spots.shift } });
    return { ...link, curve, label: labelSpot(link, curve, picture, spots) };
  });
  const more = picture.hidden.map(item => {
    const parent = byId.get(item.parent), own = byId.get(item.id);
    return { key: item.id, curve: item.direction < 0 ? connect(own, parent, { nodes }) : connect(parent, own, { nodes }), rows: [], hot: [] };
  });
  return { width: spots.width, height: spots.height, nodes, links: [...more, ...links] };
}

/** Столбцы слева направо. Дело идёт по середине, соседи стоят выше и ниже. */
function columns({ nodes, hidden, links }, width) {
  const all = [...nodes, ...hidden.map(item => ({ ...item, more: true }))];
  const layers = [...new Set(all.map(node => node.layer))].sort((a, b) => a - b);
  const room = (width - MARGIN.side * 2) / Math.max(1, layers.length - 1);
  const step = Math.min(STEP.max, Math.max(STEP.min, room));
  const total = Math.max(width, step * (layers.length - 1) + MARGIN.side * 2);
  const left = (total - step * (layers.length - 1)) / 2;
  const placed = new Map();

  layers.forEach((layer, column) => {
    const here = all.filter(node => node.layer === layer);
    const main = here.filter(node => node.place === 'main');
    const dense = main.length > 7;
    const gap = dense ? 56 : 92, small = 58;
    const near = node => average(links.filter(link => link.from === node.id || link.to === node.id)
      .map(link => placed.get(link.from === node.id ? link.to : link.from)?.y).filter(y => y !== undefined));
    if (column) main.sort((a, b) => near(a) - near(b));

    const put = (node, y, r) => placed.set(node.id, { ...node, x: left + column * step, y, r: node.more ? RADIUS.more : r, dense });
    main.forEach((node, i) => put(node, (i - (main.length - 1) / 2) * gap, dense ? RADIUS.dense : RADIUS.main));

    const edge = main.length ? (main.length - 1) / 2 * gap + (gap + small) / 2 + 6 : small / 2;
    const up = here.filter(node => node.place === 'up'), down = here.filter(node => node.place === 'down');
    const shift = main.length ? 0 : (up.length - down.length) / 2 * small;
    up.forEach((node, i) => put(node, shift - edge - i * small, RADIUS.side));
    down.forEach((node, i) => put(node, shift + edge + i * small, RADIUS.side));
  });
  return frame([...placed.values()], total);
}

/** Кольцо рисуем кольцом: сразу видно, что деньги вернулись. */
function ring({ nodes, hidden, route }, width) {
  const order = [...new Set(route.map(row => row.from))];
  const radius = Math.min(170, 80 + order.length * 22), stretch = 1.5;
  const total = Math.max(width, 640), center = { x: total / 2, y: 0 };
  const angle = id => (order.indexOf(id) / order.length) * Math.PI * 2 - Math.PI / 2;
  const main = nodes.filter(node => order.includes(node.id)).map(node => ({
    ...node, x: center.x + Math.cos(angle(node.id)) * radius * stretch, y: Math.sin(angle(node.id)) * radius, r: RADIUS.main,
  }));
  const around = [...nodes.filter(node => !order.includes(node.id)), ...hidden.map(item => ({ ...item, more: true }))];
  const placed = around.map(node => {
    const family = around.filter(other => other.parent === node.parent), i = family.indexOf(node);
    const turn = angle(node.parent) + (i - (family.length - 1) / 2) * 0.27;
    return { ...node, x: center.x + Math.cos(turn) * (radius + 118) * stretch, y: Math.sin(turn) * (radius + 118), r: node.more ? RADIUS.more : RADIUS.side };
  });
  return { ...frame([...main, ...placed], total), center };
}

function frame(nodes, width) {
  const top = Math.min(...nodes.map(node => node.y)) - MARGIN.top, bottom = Math.max(...nodes.map(node => node.y)) + MARGIN.bottom;
  const height = Math.max(MIN_HEIGHT, bottom - top);
  return { nodes, width, height, shift: -top + (height - (bottom - top)) / 2 };
}

/** Кривая от края одного кружка до края другого: четыре точки Безье. */
function connect(a, b, { nodes, center }) {
  let c0, c1;
  if (center) {
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const push = { x: middle.x + (middle.x - center.x) * 0.55, y: middle.y + (middle.y - center.y) * 0.55 };
    c0 = push; c1 = push;
  } else if (b.x > a.x + 1) {
    const half = (b.x - a.x) * 0.45, bend = Math.abs(a.y - b.y) < 2 ? -20 : 0;
    c0 = { x: a.x + half, y: a.y + bend }; c1 = { x: b.x - half, y: b.y - bend };
  } else {
    // Деньги пошли обратно: обводим стрелку снизу, чтобы она не легла на чужие кружки
    const between = nodes.filter(node => node.x >= b.x - 1 && node.x <= a.x + 1);
    const low = Math.max(...between.map(node => node.y)) + 88;
    c0 = { x: a.x + (a.x === b.x ? 90 : 0), y: low }; c1 = { x: b.x + (a.x === b.x ? 90 : 0), y: low };
  }
  return [edgePoint(a, c0, a.r + 3), c0, c1, edgePoint(b, c1, b.r + 9)];
}

function edgePoint(node, to, distance) {
  const dx = to.x - node.x, dy = to.y - node.y, length = Math.hypot(dx, dy) || 1;
  return { x: node.x + dx / length * distance, y: node.y + dy / length * distance };
}

/** Подпись ставим там, где свободнее: у веера ближе к отдельным кружкам, у одиночной стрелки посередине. */
function labelSpot(link, curve, picture, spots) {
  if (!link.hot.length) return null;
  const hot = picture.links.filter(item => item.hot.length);
  const fromMany = hot.filter(item => item.to === link.to).length > 2, toMany = hot.filter(item => item.from === link.from).length > 2;
  const t = fromMany ? 0.36 : toMany ? 0.66 : 0.5;
  const spot = pointAt(curve, t);
  const side = spots.center ? (spot.y < spots.center.y + spots.shift ? -1 : 1) : -1;
  return { x: spot.x, y: spot.y + side * (side < 0 ? 15 : 24), short: fromMany || toMany };
}

/** Точка на кривой Безье. t от 0 до 1, angle это направление движения в градусах. */
export function pointAt([p0, c0, c1, p1], t) {
  const u = 1 - t;
  const mix = key => u ** 3 * p0[key] + 3 * u * u * t * c0[key] + 3 * u * t * t * c1[key] + t ** 3 * p1[key];
  const speed = key => 3 * u * u * (c0[key] - p0[key]) + 6 * u * t * (c1[key] - c0[key]) + 3 * t * t * (p1[key] - c1[key]);
  return { x: mix('x'), y: mix('y'), angle: Math.atan2(speed('y'), speed('x')) * 180 / Math.PI };
}

export function curveLength(curve) {
  let length = 0, before = curve[0];
  for (let i = 1; i <= 24; i++) {
    const point = pointAt(curve, i / 24);
    length += Math.hypot(point.x - before.x, point.y - before.y);
    before = point;
  }
  return length;
}

const average = list => (list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : 0);
