// Сценка в окошке: след денег на снегу, кружки счетов и пёс.
// Рисуем под настоящий размер окна, поэтому при растягивании ничего не сплющивается.
import { el, fill } from '../ui/dom.js';
import { dog as hound, gallop } from './drawing.js';
import { cloud, landscape } from './land.js';
import { drawCities, drawCrowd, drawFan, drawRoute, drawSheets } from './trail.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
// Размеры рисунков: насколько пёс высок и докуда достаёт его нос
const POSES = {
  stand: { height: 119, nose: 68, room: 1 }, lie: { height: 54, nose: 60, room: 0.6 },
  rest: { height: 90, nose: 70, room: 0.8 },
};
const BARK_NOSE = 92;
const TINY = 0.4; // мельче этого пса за облачком не видно

/**
 * Где что стоит. Тропа спускается слева с холма, проходит мимо пса на переднем плане и справа уходит за холм:
 * слева прошлое, справа то, чего ещё не видно.
 */
function geometry({ W, top, bottom }, {
  spot = 0.68, gap = 0.202, tags = true, pose = 'stand', size = 1.2, dogSpot = spot, bark, stopAt = 1,
}) {
  const room = bottom - top, small = W < 320, wide = W >= 430, stands = pose === 'stand';
  const r = small ? 11 : clamp(W * 0.0417, 14, 20), under = tags && !small ? 23 : 6;
  const low = bottom - under - r, horizon = top + room * 0.3, x0 = W * spot;
  const reach = (W * stopAt - W * dogSpot - 5) / (bark ? BARK_NOSE : POSES[pose].nose);
  const tall = (low - (stands ? r * 0.7 + 4 : 0) - top) / POSES[pose].height * POSES[pose].room;
  const scale = clamp(Math.min(tall, reach, size), 0.24, 2);
  const y = x => {
    const u = (x - x0) / W;
    return low - room * 0.3 * (u < 0 ? Math.min(1.2, -u / spot) ** 1.4 : Math.min(1.3, u / (1 - spot)) ** 1.3);
  };
  const k = at => 0.78 + 0.22 * clamp((at - horizon) / (low - horizon), 0, 1.1);
  return {
    W, bottom, r, low, horizon, x0, dogX: W * dogSpot, y, k, scale, gap: W * gap, small, wide, tip: x0 + 56 * scale,
  };
}

/** Насколько открыта пасть через ms после начала лая: три раза по два «гав», потом пёс молча ждёт. */
function barkAt(ms) {
  if (ms > 4600) return 0;
  const beat = ms % 1700;
  return beat < 190
    ? Math.sin(beat / 190 * Math.PI)
    : beat > 300 && beat < 490
    ? Math.sin((beat - 300) / 190 * Math.PI)
    : 0;
}

export function steppe() {
  const land = el('g'), sky = el('g.cloud'), trail = el('g.trail'), dog = el('g'), nodes = el('g.nodes');
  const svg = el('svg.steppe', { 'aria-hidden': 'true' }, land, sky, trail, dog, nodes);
  let box, picture, place, mood = null, key = null, at = 0, reach = 0, phase = 0, speed = 0;
  let bark = { id: null, from: null }; // на какой перевод пёс лает и когда начал

  /** Нарисовать заново: сменилось состояние или размер окна. still: сразу конечный кадр, без движения. Возвращает, где у пса пасть, или null, если под словами его не видно. */
  function paint(newBox, newPicture, still) {
    [box, picture, place] = [newBox, newPicture, geometry(newBox, newPicture)];
    svg.setAttribute('viewBox', `0 0 ${box.W} ${box.H}`);
    const route = picture.route;
    if (route) {
      if (route.key !== key) { reach = Math.max(0, route.here - 1); at = Math.max(1, route.here - 1); }
      if (still || route.whole) { reach = route.whole ? route.stops.length - 1 : route.here; at = route.here; }
    }
    key = route?.key ?? null;
    if (picture.bark !== bark.id) bark = { id: picture.bark, from: null };
    drawLand();
    drawSky();
    drawTrail();
    drawDog(0, still);
    return place.scale < TINY ? null : place.dogX + 52 * place.scale;
  }

  /** Один кадр. step: сколько миллисекунд прошло с прошлого. */
  function tick(now, step) {
    if (!picture) return;
    const { route } = picture;
    const goal = route && !route.whole ? route.here : at;
    const end = route && !route.whole ? route.here : reach;
    let running = false, moved = true;
    // сначала на снегу появляется новый след
    if (reach < end) reach = Math.min(end, reach + step / 1300);
    // потом пёс бежит к новому счёту
    else if (at < goal) { at = Math.min(goal, at + step / 1600); running = at < goal; }
    else moved = false;
    speed += (Number(running) - speed) * Math.min(1, step / 110);
    phase += step * 0.02 * speed;
    if (moved) { drawLand(); drawTrail(); }
    drawDog(now);
  }

  const drawLand = () => { land.innerHTML = landscape(box, place, picture, picture.route ? at * place.gap : 0); };

  /** Туча приходит один раз, вместе с тревогой, и дальше только меняет размер. */
  function drawSky() {
    sky.innerHTML = picture.mood === 'alarm' ? cloud(box.W, box.top, place.tip) : '';
    if (picture.mood !== mood) sky.classList.toggle('arrives', picture.mood === 'alarm');
    mood = picture.mood;
  }

  function drawTrail() {
    const { route, fan, crowd, sheets, cities } = picture;
    const { ground = [], marks = [] } = route
      ? drawRoute(route, place, at, reach)
      : fan
      ? drawFan(fan, place)
      : crowd
      ? drawCrowd(crowd, place)
      : cities ? drawCities(cities, place) : sheets ? drawSheets(sheets, place) : {};
    fill(trail, ground);
    fill(nodes, marks);
  }

  function drawDog(now, still = false) {
    const { pose = 'stand', look = 1, sleep, hideSmall, inBubble } = picture, { scale } = place;
    if ((hideSmall && place.small) || (inBubble && scale < TINY)) { dog.innerHTML = ''; return; }
    const y = place.low + place.r * (pose === 'stand' ? -0.7 : 0.4);
    const side = look === 'around' ? (Math.floor(now / 2600) % 2 ? -1 : 1) : look;
    dog.setAttribute('transform',
      `translate(${place.dogX.toFixed(1)} ${y.toFixed(1)}) scale(${(side * scale).toFixed(3)} ${scale.toFixed(3)})`);
    dog.innerHTML = pose === 'lie' ? asleep(now, sleep) : pose === 'rest' ? listening(now) : onFeet(now, still);
  }

  function asleep(now, sleep) {
    const letters = sleep
      ? '<g class="zzz"><text x="47" y="-42" font-size="11">z</text><text x="57" y="-54" font-size="14">z</text><text x="69" y="-69" font-size="18">z</text></g>'
      : '';
    return `<ellipse class="shade" cy="0" rx="54" ry="5"/>${hound('sleep', { breath: Math.sin(now / 1300) })}${letters}`;
  }

  const listening = now =>
    `<ellipse class="shade" cy="0" rx="66" ry="5"/>${hound('rest', { breath: Math.sin(now / 1300) })}`;

  function onFeet(now, still) {
    const shade = `<ellipse class="shade" cy="0" rx="${(50 - speed * 10).toFixed(1)}" ry="4.500"/>`;
    const arrived = bark.id && speed < 0.1 && at >= (picture.route?.here ?? 0);
    if (arrived && !still) bark.from ??= now;
    if (picture.talks) return `${shade}${hound(!still && Math.sin(now / 95) + Math.sin(now / 41) > 0.35 ? 'bark' : 'stand', { tail: Math.sin(now / 260) * 6 + 6 })}`; // говорит: пасть открывается не ровно, как в речи
    const open = still && arrived ? 1 : bark.from === null ? 0 : barkAt(now - bark.from);
    if (open > 0.3)
      return `${shade}${hound('bark', { tail: 8 })}<path class="bark" style="opacity:${open.toFixed(2)}" d="M72-122L81-128M76-109H88M73-97L82-91"/>`;
    return `${shade}${speed > 0.15 ? gallop(phase) : hound('stand', { tail: Math.sin(now / 700) * 3 + 4 })}`;
  }

  return { svg, paint, tick };
}
