// Кадр вступления в любой момент. Рисунок зависит только от времени, поэтому ролик можно листать вперёд и назад.
import { GALLOP, POSES } from '../dog/art.js';
import { FACES } from '../graph/faces.js';
import { PAW } from '../graph/paw.js';
import { clock, money } from '../core/words.js';
import { circle, clamp, draw, mix, part, pop, shape, soft, text } from './brush.js';
import { STARTS } from './film-text.js';

const [, FOUND, MONEY, DOG, YOU] = STARTS;
// деньги: когда вышли, как часто идут дальше, сколько бегут, секунды
const HOP = { first: 0.9, every: 1.1, run: 0.8 };
const RUN = { from: 0.2, to: 4.4 };                      // пёс: когда выбежал и когда добежал
const REASONS = [
  ['Деньги нигде не задержались', 1.9], ['Раньше таких сумм тут не было', 3], ['В конце ушли через банкомат', 4.4],
];

/**
 * pen: кисть холста, { W, H }: его размер, story: см. story.js, color: цвет по имени из styles/base.css, а
 * color('font') это шрифт
 */
export function drawFrame(pen, { W, H }, time, story, color) {
  const small = W < 620, r = small ? 20 : clamp(W * 0.025, 26, 36), count = story.links.length + 1;
  const edge = small ? 34 : W * 0.11, step = (W - edge * 2) / (count - 1), middle = H * (small ? 0.5 : 0.56);
  // на телефоне путь идёт зигзагом, иначе кружки не помещаются
  const stops = Array.from(
    { length: count },
    (_, i) => ({ x: edge + step * i, y: middle + (small ? (i % 2 ? 34 : -34) : 0) }));
  const place = { pen, W, H, r, small, stops, color, story, time };
  pen.clearRect(0, 0, W, H);
  pen.textAlign = 'center';
  pen.lineCap = pen.lineJoin = 'round';

  const leave = 1 - soft(part(time, YOU, YOU + 0.5));
  if (time < FOUND + 4) drawDots(place);
  if (time > FOUND + 3) { pen.globalAlpha = leave; drawChain(place); }
  if (time > MONEY && time < DOG + 0.4) drawMoney(place);
  if (time > DOG) { pen.globalAlpha = leave; drawHunt(place); }
  if (time > YOU) drawEnd(place);
  pen.globalAlpha = 1;
}

/** Месяц переводов: слева направо дни, сверху вниз часы. Пять точек цепочки краснеют и летят на свои места. */
function drawDots({ pen, W, H, small, stops, color, story, time }) {
  const box = { left: small ? 20 : W * 0.08, right: small ? 20 : W * 0.05, top: H * 0.1, bottom: H * 0.1 };
  const size = small ? 1.7 : 2.7;
  const at = dot => ({ x: mix(box.left, W - box.right, dot.x), y: mix(box.top, H - box.bottom, dot.y) });
  const calm = 1 - soft(part(time, FOUND + 0.4, FOUND + 1.3)) * 0.84;
  const gone = 1 - soft(part(time, FOUND + 2.6, FOUND + 3.4));
  const found = soft(part(time, FOUND + 0.4, FOUND + 1));

  if (!small) {
    pen.globalAlpha = part(time, 0.2, 1) * calm * gone;
    text(
      { pen, color },
      ['ночь', 'утро', 'день', 'вечер'].map((word, i) => ({
        word, x: box.left - 38, y: mix(box.top, H - box.bottom, i / 4 + 0.13),
      })),
      14,
      '--mute');
  }
  pen.fillStyle = color('--ink');
  story.dots.forEach((dot, i) => {
    const seen = part(time, 0.2 + dot.x * 2.6, 0.5 + dot.x * 2.6);
    if (!seen || dot.hot >= 0) return;
    const { x, y } = at(dot);
    pen.globalAlpha = seen * (0.42 + (i % 5) * 0.09) * calm * gone;
    circle(pen, x, y, size * seen);
    pen.fill();
  });
  for (const dot of story.dots) {
    if (dot.hot < 0) continue;
    const seen = part(time, 0.2 + dot.x * 2.6, 0.5 + dot.x * 2.6);
    const start = at(dot);
    const a = stops[dot.hot];
    const b = stops[dot.hot + 1];
    const goal = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const fly = soft(part(time, FOUND + 2.3 + dot.hot * 0.13, FOUND + 3.2 + dot.hot * 0.13));
    const melt = 1 - part(time, FOUND + 3.5, FOUND + 3.9);
    const x = mix(start.x, goal.x, fly), y = mix(start.y, goal.y, fly) - Math.sin(fly * Math.PI) * 50;
    pen.fillStyle = found ? color('--high') : color('--ink');
    for (const wave of found ? [part(time, FOUND + 0.7, FOUND + 1.5), part(time, FOUND + 1.4, FOUND + 2.2)] : []) {
      pen.globalAlpha = (1 - wave) * 0.3 * (1 - fly);
      circle(pen, x, y, size + wave * 30);
      pen.fill();
    }
    pen.globalAlpha = seen * mix(0.6, 1, found) * melt;
    circle(pen, x, y, mix(mix(size, small ? 3.4 : 5, found), small ? 6 : 8, fly) * seen);
    pen.fill();
  }
}

/** Счета и стрелки. Пока по ним никто не прошёл, они серые: деньги делают их чёрными, а пёс красными. */
function drawChain({ pen, r, stops, color, time }) {
  const passed = moneyAt(time), dogX = houndAt(stops, time)?.x ?? -Infinity;
  stops.slice(1).forEach((to, i) => {
    const from = stops[i];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const grow = soft(part(time, FOUND + 3.4 + i * 0.08, FOUND + 4 + i * 0.08));
    const at = far => ({ x: mix(from.x, to.x, far / length), y: mix(from.y, to.y, far / length) });
    const a = at(mix(length / 2, r + 3, grow));
    const b = at(mix(length / 2, length - r - 6, grow));
    if (!grow) return;
    pen.strokeStyle = color(dogX >= to.x ? '--high' : passed >= i + 1 ? '--ink' : '--edge');
    pen.lineWidth = 2;
    pen.beginPath();
    pen.moveTo(a.x, a.y);
    pen.lineTo(b.x, b.y);
    const turn = Math.atan2(to.y - from.y, to.x - from.x);
    if (grow > 0.9)
      for (const side of [-1, 1]) {
        pen.moveTo(b.x, b.y);
        pen.lineTo(b.x - Math.cos(turn + side * 0.6) * 9, b.y - Math.sin(turn + side * 0.6) * 9);
      }
    pen.stroke();
  });
  stops.forEach(({ x, y }, i) => {
    const size = pop(part(time, FOUND + 3.1 + i * 0.08, FOUND + 3.6 + i * 0.08));
    const tone = color(dogX >= x ? '--high' : passed >= i && time > MONEY + 0.3 ? '--ink' : '--edge');
    if (size <= 0) return;
    pen.save();
    pen.translate(x, y);
    pen.scale(size, size);
    pen.fillStyle = '#fff';
    pen.strokeStyle = tone;
    pen.lineWidth = 2.4;
    circle(pen, 0, 0, r);
    pen.fill();
    pen.stroke();
    pen.scale(r / 24, r / 24);
    pen.strokeStyle = color('--ink');
    pen.lineWidth = 1.7;
    pen.stroke(shape(FACES[i === stops.length - 1 ? 'cash' : 'person']));
    pen.restore();
  });
}

/** Сколько счетов прошли деньги: 2,5 значит, что они на полпути от третьего к четвёртому. */
function moneyAt(time) {
  const t = time - MONEY - HOP.first, hop = Math.floor(t / HOP.every);
  return t < 0 ? 0 : hop + soft(clamp((t - hop * HOP.every) / HOP.run));
}

function drawMoney({ pen, H, r, small, stops, color, story, time }) {
  const last = stops.length - 1;
  const at = Math.min(last, moneyAt(time));
  const hop = Math.min(last - 1, Math.floor(at));
  const from = stops[hop];
  const to = stops[hop + 1];
  const far = at - hop;
  const { links } = story;
  const next = links[hop + 1] ?? links[hop];
  const seen = part(time, MONEY + 0.2, MONEY + 0.6) * (1 - part(time, DOG, DOG + 0.3));
  const x = mix(from.x, to.x, far), y = mix(from.y, to.y, far) - (r + 24), gone = at >= last;
  const label = { pen, color };
  pen.globalAlpha = seen;
  // на телефоне сумма стоит выше всех кружков
  const above = small ? Math.min(...stops.map(stop => stop.y)) - r - 34 : y - 22;
  text(label,
    [
      {
        word: money(gone ? links[last - 1].amount : links[hop].amount),
        x: clamp(x, small ? 62 : 80, stops[last].x + (small ? -14 : 10)),
        y: above,
      },
    ],
    small ? 18 : 24,
    gone ? '--high' : '--ink',
    700);
  if (!gone) {
    pen.fillStyle = color('--ink');
    circle(pen, x, y, 13);
    pen.fill();
    text({ pen, color: name => (name === 'font' ? color(name) : '#fff') }, [{ word: '₸', x, y: y + 5 }], 15, '', 700);
  }
  const minute = gone ? links.at(-1).time : mix(links[hop].time, next.time, far);
  text(label,
    [{ word: clock(minute), x: pen.canvas.clientWidth / 2, y: H * 0.16 + 26 }],
    small ? 46 : 64,
    '--ink',
    700);
}

/** Где пёс: бежит по тем же счетам. null, если ещё не выбежал. */
function houndAt(stops, time) {
  const t = part(time, DOG + RUN.from, DOG + RUN.to);
  if (time < DOG + RUN.from) return null;
  const from = -90;
  const x = mix(from, stops.at(-1).x, t);
  const i = stops.findIndex(stop => stop.x >= x - 0.01);
  const a = stops[i - 1];
  const b = stops[i] ?? stops.at(-1);
  return { x, y: a ? mix(a.y, b.y, (x - a.x) / (b.x - a.x)) : b.y, over: t >= 1, far: x - from };
}

function drawHunt({ pen, W, H, r, small, stops, color, story, time }) {
  const hound = houndAt(stops, time);
  const size = small ? 0.62 : clamp(W / 1200, 0.9, 1.25);
  const whole = pen.globalAlpha;
  const label = { pen, color };
  const score = Math.round(story.score * soft(part(time, DOG + 0.7, DOG + RUN.to)));
  pen.globalAlpha = whole * part(time, DOG + 0.3, DOG + 0.7);
  text(label,
    [{ word: String(score), x: W / 2, y: H * 0.16 + 26 }],
    small ? 60 : 84,
    score >= 70 ? '--high' : score >= 40 ? '--medium' : '--low',
    700);
  text(label, [{ word: 'риск из 100', x: W / 2, y: H * 0.16 + (small ? 48 : 54) }], 15, '--mute');
  if (hound) {
    pen.globalAlpha = whole;
    pen.fillStyle = color('--high');
    for (let x = stops[0].x + r + 14, i = 0; x < hound.x - 30 * size; x += 15, i++) {
      const next = stops.findIndex(stop => stop.x >= x), a = stops[next - 1], b = stops[next];
      if (!a || x - a.x < r + 6 || b.x - x < r + 12) continue;
      pen.save();
      pen.translate(x, mix(a.y, b.y, (x - a.x) / (b.x - a.x)) + (i % 2 ? 6 : -6));
      pen.rotate(Math.atan2(b.y - a.y, b.x - a.x));
      pen.fill(shape(PAW));
      pen.restore();
    }
    const lift = small ? 6 : 8;
    draw(label,
      hound.over ? POSES.stand : GALLOP[Math.floor(hound.far / (17 * size)) % GALLOP.length],
      hound.x,
      hound.y - (hound.over ? r - 3 : lift),
      size,
      hound.over ? wag(time) : 0);
  }
  REASONS.forEach(([word, when], i) => {
    const seen = soft(part(time, DOG + when, DOG + when + 0.4));
    const y = H * (small ? 0.76 : 0.86) + (small ? i * 24 : 0) + (1 - seen) * 8;
    pen.globalAlpha = whole * seen;
    text(label, [{ word, x: small ? W / 2 : W * (0.2 + i * 0.3), y }], small ? 15 : 17, '--ink', 600);
  });
}

/** В конце пёс просто сидит и ждёт, что решит человек. */
function drawEnd({ pen, W, H, color, time }) {
  const seen = soft(part(time, YOU + 0.3, YOU + 0.8));
  pen.globalAlpha = seen;
  draw({ pen, color }, POSES.sit, W / 2, H * 0.94 + (1 - seen) * 14, H * 0.8 / POSES.sit.h, wag(time) * 0.6);
}

const wag = time => Math.sin(time * 9) * 8 * (Math.sin(time * 1.1) > -0.2 ? 1 : 0);
