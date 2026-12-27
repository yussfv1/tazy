// Что лежит на снегу перед псом: путь денег, веер отправителей, тропинки к магазину, окна под снегом.
// Каждая функция возвращает { ground, marks }: ground ляжет под пса, marks поверх него.
import { levelOf } from '../core/score.js';
import { clock, money, number } from '../core/words.js';
import { curveLength, pointAt } from '../graph/curve.js';
import { shortId } from '../graph/labels.js';
import { PAW } from '../graph/paw.js';
import { el } from '../ui/dom.js';

const n = value => value.toFixed(1);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** Путь денег: кружки, следы между ними и пустое место впереди. at: у какого счёта пёс, reach: докуда дошли деньги. */
export function drawRoute(route, place, at, reach) {
  const ground = [], marks = [], last = route.stops.length - 1;
  const spot = i => {
    const x = place.x0 + (i - at) * place.gap, y = place.y(x), k = place.k(y);
    return { x, y, k, r: place.r * k };
  };
  const seen = point => point.x > -40 && point.x < place.W + 40;

  for (let i = 0; i < last; i++) {
    const a = spot(i), b = spot(i + 1), part = clamp(reach - i, 0, 1);
    if (!part || !(seen(a) || seen(b))) continue;
    const curve = between(a, b), k = (a.k + b.k) / 2, sums = place.wide || route.sums;
    const tag = !place.small
      && route.tone !== 'calm'
      && (a.x + b.x) / 2 > 24
      && tagPoint(a, b, sums, i + 1 === route.here);
    ground.push(band(curve, k, part, route.tone), ...prints(curve, k, part, route.tone, tag));
    if (part < 1) marks.push(coin(pointAt(curve, part)));
    else if (tag) marks.push(...linkTag(route.links[i], tag, sums));
  }
  for (let i = 0; i <= last; i++) {
    const point = spot(i);
    const inside = point.x > 25 && point.x < place.W - 25;
    const grown = clamp((reach - i + 0.06) / 0.06, 0, 1);
    if (grown && seen(point))
      marks.push(stop(route.stops[i], point, {
        here: i === route.here && route.tone !== 'calm', grown, tag: inside && !place.small, tone: route.tone,
      }));
  }
  if (route.next && reach >= last && at > last - 0.03) {
    const a = spot(last), b = spot(last + 1);
    ground.push(...prints(between(a, b), (a.k + b.k) / 2, 1, 'next'));
    marks.push(el('g.stop.unknown',
      { transform: `translate(${n(b.x)} ${n(b.y)})` },
      el('circle', { r: n(b.r) }),
      el('text.score', { y: 5 }, '?'),
      route.soon && !place.small && el('text.when', { y: n(b.r + 14) }, `≈ ${clock(route.soon)}`)));
  }
  return { ground, marks };
}

/** Несколько отправителей или получателей: веер следов. Числа не пишем, мелко. */
export function drawFan({ me, before, after, tone }, place) {
  const ground = [];
  const marks = [];
  const { low, horizon, bottom, W } = place;
  const centre = { x: place.x0, y: low, r: place.r, k: 1 };
  const side = (list, sign) => list.forEach((person, i) => {
    const many = list.length > 6, t = list.length === 1 ? -0.3 : (i / (list.length - 1)) * 2 - 1;
    const point = {
      x: place.x0 + sign * W * 0.38 * (1 - 0.3 * t * t),
      y: low + t * (t < 0 ? low - horizon - 12 : bottom - low - 9),
      r: many ? 5 : 7,
      k: 0.72,
    };
    const curve = sign < 0 ? straight(point, centre) : straight(centre, point);
    // когда людей много, лапы сливаются, хватит точек
    ground.push(...(many ? [el(`path.path-in.${tone}`, { d: line(curve) })] : prints(curve, 0.75, 1, tone)));
    marks.push(el('circle', {
      class: `dot ${tone === 'hot' ? levelOf(person.score).id : 'low'}`,
      cx: n(point.x),
      cy: n(point.y),
      r: point.r,
    }));
  });
  side(before, -1);
  side(after, +1);
  marks.push(stop(me, centre, { here: true, grown: 1, tag: !place.small, tone: 'hot' }));
  return { ground, marks };
}

/** Магазин на снегу. Сколько людей ему платили, столько тропинок к нему протоптано. */
export function drawCrowd({ count }, place) {
  const { horizon, bottom, W, x0, small } = place;
  const depth = bottom - horizon;
  const y = horizon + depth * 0.36;
  const size = small ? 0.72 : place.wide ? 1.25 : 1;
  const door = { x: x0 + 13 * size, y: y + 15 * size }, ground = [];
  for (let i = 0; i < count; i++) {
    const chance = ((i * 47 + 13) % 23) / 23;
    const t = count === 1 ? 0.5 : (i + 0.7 * (chance - 0.5)) / (count - 1);
    const turn = Math.PI * (1.05 - 1.1 * t);
    const deep = bottom - door.y - 3;
    const far = {
      x: door.x + Math.cos(turn) * W * (0.36 + 0.2 * chance),
      y: door.y + 5 + Math.sin(turn) * deep * (0.7 + 0.3 * chance),
    };
    const near = { x: door.x + Math.cos(turn) * 16 * size, y: door.y + 2 + Math.abs(Math.sin(turn)) * 5 };
    ground.push(el('path.path-in', {
      d: line([
        far, { x: far.x + (near.x - far.x) * 0.3, y: far.y + 16 * (chance - 0.5) },
        { x: near.x + (far.x - near.x) * 0.24, y: near.y + (far.y - near.y) * 0.5 }, near,
      ]),
    }));
  }
  const shop = el('g.shop', { transform: `translate(${n(x0)} ${n(y + 14 * size)}) scale(${size})` },
    el('path.wall', { d: 'M-31 0V-27H31V0Z' }), el('path.glass', { d: 'M-25-3V-18H-7V-3Z' }),
    el('path.door', { d: 'M5 0V-20H21V0Z' }),
    el('path.awning', {
      d: 'M-36-27L-31-43H31L36-27C33-21 27-21 24-27C21-21 15-21 12-27C9-21 3-21 0-27C-3-21-9-21-12-27C-15-21-21-21-24-27C-27-21-33-21-36-27Z',
    }),
    el('path.roof', { d: 'M-34-42C-30-51-14-49-6-51S22-52 34-42Z' }));
  return { ground: [...ground, shop], marks: [] };
}

/** Два города, где почти сразу заплатили с одного счёта. Между ними столбы, как у дороги, и расстояние. */
export function drawCities({ from, to, km }, place) {
  const { W, horizon, bottom, small } = place;
  const y = horizon + (bottom - horizon) * 0.5;
  const size = small ? 0.7 : place.wide ? 1.3 : 1;
  const half = Math.max(from.city.length, to.city.length, 7) * 3.9 + 9, edge = (half + 8) * size;
  const sign = (row, x) => el('g.sign', { transform: `translate(${n(x)} ${n(y)}) scale(${size})` },
    el('path.post', { d: 'M0 14V-12' }), el('rect', { x: n(-half), y: -40, width: n(half * 2), height: 30, rx: 4 }),
    el('text.city', { y: -20 }, row.city), !small && el('text.when', { y: 30 }, clock(row.time)));
  const road = [
    { x: edge, y: y + 14 }, { x: W * 0.3, y: bottom - 6 }, { x: W * 0.7, y: bottom - 6 }, { x: W - edge, y: y + 14 },
  ];
  const middle = pointAt(road, 0.5);
  return {
    ground: [el('path.path-in.hot', { d: line(road) }), sign(from, edge), sign(to, W - edge)],
    marks: [el('text.km', { x: n(middle.x), y: n(middle.y - 6) }, `${number(km)} км`)],
  };
}

/** Что пёс видит, а что закрыто: открытый лист стоит на снегу, остальные окна замело. */
export function drawSheets(sheets, place) {
  const { W, horizon, bottom, small } = place;
  const size = small ? 0.62 : place.wide ? 1.3 : 1;
  const base = horizon + (bottom - horizon) * 0.52;
  return { marks: [], ground: sheets.map(({ open, title, at }) => el('g',
    { transform: `translate(${n(W * at)} ${n(base)}) scale(${size})` },
    open
      ? [
        el('path.paper', { d: 'M-34 4V-50H34V4Z' }),
        el('path.lines', { d: 'M-26-34H-6M0-34H26M-26-24H4M10-24H26M-26-14H-12M-6-14H26M-26-4H8M14-4H26' }),
        el('path.cap', { d: 'M-34-50H34V-42H-34Z' }),
      ]
      : [
        el('path.paper', { d: 'M-34 4V-46H34V4Z' }), el('path.cap', { d: 'M-34-46H34V-38H-34Z' }),
        el('path.mound', { d: 'M-46 6C-44-14-38-31-26-33C-14-36-6-29 6-31C18-34 32-30 37-20C42-10 45-2 47 6Z' }),
      ],
    !small && el('text.id', { y: 22 }, title))) };
}

/** Кривая от кружка до кружка. Немного провисает, как тропа в низине. */
function between(a, b) {
  const start = { x: a.x + a.r + 3, y: a.y + 3 };
  const end = { x: b.x - b.r - 4, y: b.y + 3 };
  const width = end.x - start.x;
  const sag = Math.min(16, width * 0.24);
  return [start, { x: start.x + width * 0.32, y: start.y + sag }, { x: end.x - width * 0.32, y: end.y + sag }, end];
}
function straight(a, b) {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const at = d => ({ x: a.x + (b.x - a.x) * d / length, y: a.y + (b.y - a.y) * d / length });
  return [at(a.r + 3), at(length * 0.36), at(length * 0.64), at(length - b.r - 5)];
}

const line = ([p0, c0, c1, p1]) =>
  `M${n(p0.x)} ${n(p0.y)}C${n(c0.x)} ${n(c0.y)} ${n(c1.x)} ${n(c1.y)} ${n(p1.x)} ${n(p1.y)}`;
const band = (curve, k, part, tone) => el(`path.band.${tone}`, {
  d: line(curve),
  'stroke-width': n(15 * k),
  pathLength: 1,
  'stroke-dasharray': part < 1 ? `${part.toFixed(3)} 2` : null,
});

/** tag: где стоит время перевода. Под ним отпечатков не рисуем, иначе цифры не прочитать. */
function prints(curve, k, part, tone, tag) {
  const count = Math.max(2, Math.round(curveLength(curve) / (13 * k))), list = [];
  for (let i = 0; i < count && (i + 0.5) / count <= part; i++) {
    const { x, y, angle } = pointAt(curve, (i + 0.5) / count);
    if (tag && Math.abs(x - tag.x) < 21 && Math.abs(y - tag.y + 4) < 11) continue;
    list.push(el(`path.paw.${tone}`, {
      d: PAW,
      style: tone === 'next' ? `--i:${i};--fade:${(1 - i / count).toFixed(2)}` : null,
      transform: `translate(${n(x)} ${n(y)}) rotate(${angle.toFixed(0)}) scale(${(1.12 * k).toFixed(2)}) translate(0 ${i % 2 ? 3.8 : -3.8})`,
    }));
  }
  return list;
}

/** Деньги бегут впереди и оставляют след. */
const coin = ({ x, y }) => el('g.coin',
  { transform: `translate(${n(x)} ${n(y)})` },
  el('circle', { r: 9 }),
  el('text', { y: 4.4 }, '₸'));

function stop({ id, score, name }, { x, y, r }, { here, grown, tag, tone }) {
  const level = tone === 'calm' ? 'low' : levelOf(score).id;
  return el('g',
    {
      class: `stop ${level}${here ? ' here' : ''}`,
      transform: `translate(${n(x)} ${n(y)}) scale(${grown.toFixed(2)})`,
    },
    here && el('circle.halo', { r: n(r + 4) }),
    el('circle.body', { r: n(r) }),
    el('text.score', { y: n(r * 0.34), 'font-size': n(r * 0.98) }, String(score)),
    tag
      && (
        name
          ? el('text.id', { y: n(r + 14 + (here ? 3 : 0)) }, name)
          : secret(shortId(id), 0, r + 14 + (here ? 3 : 0), 'id')));
}

/** Подпись перевода стоит над следом. dogNear: у дальнего кружка стоит пёс, отодвигаем её от его хвоста. */
const tagPoint = (a, b, sums, dogNear) => ({
  x: (a.x + b.x) / 2 + (sums && b.y > a.y ? (dogNear ? -9 : 5) : 0),
  y: (a.y + b.y) / 2 - 3,
});

/** Время, а если есть место, то и сумма. */
function linkTag({ amount, time }, { x, y }, sums) {
  const when = el('text.when', { x: n(x), y: n(y) }, clock(time));
  return sums ? [secret(money(amount), x, y - 16, 'sum'), when] : [when];
}

/** Подпись, которую можно засыпать снегом: сумма или номер счёта. */
function secret(text, x, y, kind) {
  const half = text.length * (kind === 'sum' ? 3.1 : 3.2) + 1;
  return el('g.secret', { transform: `translate(${n(x)} ${n(y)})` },
    el('path.heap', {
      d: `M${n(-half)} 3C${n(-half - 2)}-5 ${n(-half + 4)}-9 ${n(-half * 0.4)}-9C${n(half * 0.1)}-13 ${n(half - 7)}-11 ${n(half - 2)}-6C${n(half + 3)}-2 ${n(half + 1)} 4 ${n(half - 4)} 4H${n(-half + 4)}Z`,
    }),
    el(`text.${kind}`, null, text));
}
