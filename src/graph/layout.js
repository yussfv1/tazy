// Куда поставить каждый счёт и как провести стрелки. Только числа, без страницы: это легко проверить тестом.

export const HILLS = 78;               // полоса холмов над графом
const MARGIN = { side: 66, top: HILLS + 56, bottom: 64 };
const STEP = { min: 132, max: 290 };   // расстояние между столбцами
const MIN_HEIGHT = 380;
const SIZE = {                         // радиус кружка и место по высоте
  main: { r: 25, gap: 92 },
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
  const links = picture.links.map(link => {
    const curve = connect(byId.get(link.from), byId.get(link.to), link.hot.length ? middle : null, nodes);
    return { ...link, curve, label: labelSpot(link, curve, picture, middle) };
  });
  return { width: total, height, nodes, links };
}

/** Столбцы слева направо: один столбец это один шаг денег. */
function columns({ nodes, links }, width) {
  const inColumn = nodes.filter(node => node.place === 'main' || node.place === 'calm');
  const layers = [...new Set(inColumn.map(node => node.layer))].sort((a, b) => a - b);
  const has = place => nodes.some(node => node.place === place);
  const side = MARGIN.side + (has('outer') ? NEAR.outer : has('above') || has('below') ? NEAR.spread - 6 : 0);
  const step = clamp((width - side * 2) / Math.max(1, layers.length - 1), STEP.min, STEP.max);
  const total = Math.max(width, step * (layers.length - 1) + side * 2);
  const left = (total - step * (layers.length - 1)) / 2;
  const placed = new Map();

  // Сначала середина, потом края: тогда к каждому столбцу уже известно, где стоят его соседи
  for (const layer of [...layers].sort((a, b) => Math.abs(a) - Math.abs(b))) {
    const list = order(inColumn.filter(node => node.layer === layer), node => {
      const known = links.map(link => (link.from === node.id ? link.to : link.to === node.id ? link.from : null)).filter(id => placed.has(id));
      return average(known.map(id => placed.get(id).y));
    });
    const dense = list.filter(node => node.place === 'main').length > 7;
    const sizes = list.map(node => (node.place === 'calm' ? SIZE.calm : dense ? SIZE.dense : SIZE.main));
    let y = -sizes.reduce((sum, size) => sum + size.gap, 0) / 2;
    list.forEach((node, i) => {
      y += sizes[i].gap / 2;
      placed.set(node.id, { ...node, dense, r: sizes[i].r, x: left + (layer - layers[0]) * step, y });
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

/** Кривая от края одного кружка до края другого: четыре точки Безье. */
function connect(a, b, center, nodes) {
  const near = [a, b].find(node => ['above', 'below', 'outer'].includes(node.place));
  if (near) return straight(a, b, near === a ? b : a);

  let c0, c1;
  if (center) {
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    c0 = c1 = { x: middle.x + (middle.x - center.x) * 0.55, y: middle.y + (middle.y - center.y) * 0.55 };
  } else if (b.x > a.x + 1) {
    const half = (b.x - a.x) * 0.45, sag = Math.abs(a.y - b.y) < 2 ? 26 : 0; // ровная стрелка немного провисает, над ней место для подписи
    c0 = { x: a.x + half, y: a.y + sag };
    c1 = { x: b.x - half, y: b.y + sag };
  } else {
    // Деньги пошли обратно: обводим стрелку снизу, чтобы она не легла на чужие кружки
    const low = Math.max(...nodes.filter(node => node.x >= b.x - 1 && node.x <= a.x + 1).map(node => node.y)) + 88;
    const bow = a.x === b.x ? 90 : 0;
    c0 = { x: a.x + bow, y: low };
    c1 = { x: b.x + bow, y: low };
  }
  return [edgePoint(a, c0, a.r + 3), c0, c1, edgePoint(b, c1, b.r + 9)];
}

/** Короткая линия к соседу. Если сосед внизу, начинаем её под подписью главного счёта, чтобы не перечеркнуть текст. */
function straight(a, b, main) {
  const end = (node, other, gap) => {
    const dx = other.x - node.x, dy = other.y - node.y;
    if (node !== main || dy < Math.abs(dx) * 0.8) return edgePoint(node, other, node.r + gap);
    const under = (node.r + 34 + gap) / dy;
    return { x: node.x + dx * under, y: node.y + dy * under };
  };
  const from = end(a, b, 3), to = end(b, a, 9);
  return [from, mix(from, to, 0.33), mix(from, to, 0.67), to];
}

function edgePoint(node, to, distance) {
  const dx = to.x - node.x, dy = to.y - node.y, length = Math.hypot(dx, dy) || 1;
  return { x: node.x + dx / length * distance, y: node.y + dy / length * distance };
}

/** Подпись ставим там, где свободнее: у веера ближе к отдельным кружкам, у одиночной стрелки посередине. */
function labelSpot(link, curve, picture, center) {
  if (!link.hot.length) return null;
  if (center) {
    const spot = pointAt(curve, 0.5), dx = (spot.x - center.x) / center.stretch, dy = spot.y - center.y, length = Math.hypot(dx, dy) || 1, side = dx / length;
    return { x: spot.x + side * 20, y: spot.y + dy / length * 24 + 5, anchor: side > 0.5 ? 'start' : side < -0.5 ? 'end' : 'middle', lines: 1 };
  }
  const hot = picture.links.filter(item => item.hot.length);
  const fromMany = hot.filter(item => item.to === link.to).length > 2, toMany = hot.filter(item => item.from === link.from).length > 2;
  const spot = pointAt(curve, fromMany ? 0.36 : toMany ? 0.66 : 0.5);
  if (fromMany || toMany) return { x: spot.x, y: spot.y - 11, anchor: 'middle', lines: 1, short: true };
  const flat = Math.abs(curve[0].y - curve[3].y) < 2;
  return { x: spot.x, y: flat ? curve[0].y - 4 : spot.y - 14, anchor: 'middle', lines: 2 };
}

/** Точка на кривой Безье. t от 0 до 1, angle это направление движения в градусах. */
export function pointAt([p0, c0, c1, p1], t) {
  const u = 1 - t;
  const place = key => u ** 3 * p0[key] + 3 * u * u * t * c0[key] + 3 * u * t * t * c1[key] + t ** 3 * p1[key];
  const speed = key => 3 * u * u * (c0[key] - p0[key]) + 6 * u * t * (c1[key] - c0[key]) + 3 * t * t * (p1[key] - c1[key]);
  return { x: place('x'), y: place('y'), angle: Math.atan2(speed('y'), speed('x')) * 180 / Math.PI };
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

const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const average = list => (list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : 0);
