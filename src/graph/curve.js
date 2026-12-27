// Стрелки графа: кривые Безье из четырёх точек. Только числа, без страницы.

const BESIDE = 44; // на сколько встречная стрелка ниже
/**
 * Кривая от края одного кружка до края другого. center: середина кольца, если граф нарисован кольцом.
 * twin: между этими счетами есть и встречная стрелка
 */
export function connect(a, b, center, nodes, twin = false) {
  const near = [a, b].find(node => ['above', 'below', 'outer'].includes(node.place));
  if (near) return straight(a, b, near === a ? b : a);

  let c0, c1;
  if (center) {
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    c0 = c1 = { x: middle.x + (middle.x - center.x) * 0.55, y: middle.y + (middle.y - center.y) * 0.55 };
  } else if (b.x > a.x + 1) {
    // на прямой стоит чужой счёт: обходим его снизу
    const half = (b.x - a.x) * 0.45, sag = nodes.some(node => blocks(node, a, b)) ? 104 : 0;
    c0 = { x: a.x + half, y: a.y + sag };
    c1 = { x: b.x - half, y: b.y + sag };
  } else if (twin && !nodes.some(node => node.x > b.x + 1 && node.x < a.x - 1)) {
    // деньги вернулись тому, кто платил, и между ними никого нет: ведём стрелку рядом со встречной, чуть ниже
    const half = (a.x - b.x) * 0.45;
    c0 = { x: a.x - half, y: a.y + BESIDE };
    c1 = { x: b.x + half, y: b.y + BESIDE };
  } else {
    // Деньги пошли обратно: обводим стрелку снизу, чтобы она не легла на чужие кружки
    const low = Math.max(...nodes.filter(node => node.x >= b.x - 1 && node.x <= a.x + 1).map(node => node.y)) + 88;
    const bow = a.x === b.x ? 90 : 0;
    c0 = { x: a.x + bow, y: low };
    c1 = { x: b.x + bow, y: low };
  }
  return [edgePoint(a, c0, a.r + 1), c0, c1, edgePoint(b, c1, b.r + 5)];
}

const blocks = (node, a, b) => node !== a && node !== b && node.x > a.x + 1 && node.x < b.x - 1
  && Math.abs(a.y - b.y) < 2 && Math.abs(node.y - a.y) < node.r + 8;

/** Короткая линия к соседу. Если сосед внизу, начинаем её под подписью главного счёта, чтобы не перечеркнуть текст. */
function straight(a, b, main) {
  const end = (node, other, gap) => {
    const dx = other.x - node.x, dy = other.y - node.y;
    if (node !== main || dy < Math.abs(dx) * 0.8) return edgePoint(node, other, node.r + gap);
    const under = (node.r + 34 + gap) / dy;
    return { x: node.x + dx * under, y: node.y + dy * under };
  };
  const from = end(a, b, 1), to = end(b, a, 5);
  return [from, mix(from, to, 0.33), mix(from, to, 0.67), to];
}

function edgePoint(node, to, distance) {
  const dx = to.x - node.x, dy = to.y - node.y, length = Math.hypot(dx, dy) || 1;
  return { x: node.x + dx / length * distance, y: node.y + dy / length * distance };
}

/** Точка на кривой. t от 0 до 1, angle это направление движения в градусах. */
export function pointAt([p0, c0, c1, p1], t) {
  const u = 1 - t;
  const place = key => u ** 3 * p0[key] + 3 * u * u * t * c0[key] + 3 * u * t * t * c1[key] + t ** 3 * p1[key];
  const speed = key => 3 * u * u * (c0[key] - p0[key])
    + 6 * u * t * (c1[key] - c0[key])
    + 3 * t * t * (p1[key] - c1[key]);
  return { x: place('x'), y: place('y'), angle: Math.atan2(speed('y'), speed('x')) * 180 / Math.PI };
}

export const pointsOn = (curve, count = 24) => Array.from({ length: count + 1 }, (_, i) => pointAt(curve, i / count));

export function curveLength(curve) {
  const points = pointsOn(curve);
  return points.slice(1).reduce(
    (length, point, i) => length + Math.hypot(point.x - points[i].x, point.y - points[i].y),
    0);
}

const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
