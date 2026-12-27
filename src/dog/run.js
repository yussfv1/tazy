// Пёс бежит по следу: от первого перевода к последнему, а граф загорается за ним.
import { after, clock, money } from '../core/words.js';
import { el } from '../ui/dom.js';
import { curveLength, pointAt } from '../graph/curve.js';
import { standing } from './drawing.js';

const SCALE = 0.52;
const LIFT = 20;              // бежит чуть выше стрелки, чтобы под лапами было видно след
const SPEED = 0.24;           // пикселей за миллисекунду
const REST = 420;             // остановка у счёта, чтобы успеть прочитать
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(done => setTimeout(done, ms));

/**
 * route: переводы по порядку; parts: нарисованные части из drawGraph; say(text): строка над графом;
 * follow(point): где сейчас пёс, чтобы экран ехал за ним; ending: что стало с деньгами.
 * Возвращает функцию «стоп».
 */
export function runAlong({ svg, scene, parts, route, ending, say, follow, done }) {
  let stopped = false;
  const curves = new Map(scene.links.map(link => [link.key, link.curve]));
  // отдыхает пёс на самом кружке: так он не закрывает суммы на стрелках
  const tops = new Map(scene.nodes.map(({ id, x, y, r }) => [id, { x, y: y - r + LIFT }]));
  const steps = route.map(row => ({ row, key: `${row.from} ${row.to}` })).filter(step => curves.has(step.key));
  const hurry = Math.max(1, steps.length / 7); // длинное дело проходим быстрее
  const dog = el('g.runner', { 'aria-hidden': 'true' });
  svg.append(dog);
  svg.classList.add('running');
  let phase = 0, facing = 1;

  const stand = (point, tail = 0) => {
    dog.setAttribute('transform', `translate(${point.x.toFixed(1)} ${(point.y - LIFT).toFixed(1)}) scale(${facing * SCALE} ${SCALE})`);
    dog.innerHTML = standing(phase, tail ? 0 : 1, tail);
    follow(point);
  };
  const move = (from, to, at, time) => new Promise(finish => {
    let start = 0, before = 0;
    const tick = now => {
      if (stopped) return finish();
      start ||= now;
      const part = Math.min(1, (now - start) / time), point = at(part);
      phase += Math.min(60, now - (before || now)) * 0.015;
      before = now;
      if (Math.abs(to.x - from.x) > 4) facing = to.x > from.x ? 1 : -1;
      stand(point);
      if (part < 1) requestAnimationFrame(tick); else finish();
    };
    requestAnimationFrame(tick);
  });
  const light = id => parts.nodes.get(id)?.classList.add('lit');
  /** Коротко перебежать по прямой: со счёта на след и обратно. */
  const step = (from, to) => {
    if (still.matches) return null;
    const width = to.x - from.x, height = to.y - from.y;
    const time = Math.min(260, 60 + Math.hypot(width, height) * 2) / hurry;
    return move(from, to, part => ({ x: from.x + width * part, y: from.y + height * part }), time);
  };

  const run = async () => {
    let place = null;
    for (const { row, key } of steps) {
      if (stopped) break;
      const curve = curves.get(key), start = curve[0], end = curve[3];
      if (place) await step(place, start);
      light(row.from);
      say(row.wallet
        ? `${clock(row.time)}. Почти столько же, ${money(row.amount)}, ${after(row.delay)} пришло на кошелёк ${row.to}.`
        : `${clock(row.time)}. Со счёта ${row.from} ушло ${money(row.amount)} на ${row.to}.`);
      if (still.matches) await wait(900 / hurry);
      else await move(start, end, t => pointAt(curve, t), Math.max(380, curveLength(curve) / SPEED) / hurry);
      if (stopped) break;
      parts.links.get(key).classList.add('lit');
      light(row.to);
      place = tops.get(row.to);
      await step(end, place);
      if (!stopped) stand(place, 6);
      await wait(REST / hurry);
    }
    if (!stopped) finishRun();
  };

  const finishRun = () => {
    const last = steps.at(-1).row, spot = tops.get(last.to), began = performance.now();
    say(last.wallet
      ? `След привёл на кошелёк ${last.to}. Без второго файла он обрывался бы на счёте ${last.from}.`
      : `${last.channel === 'atm' ? 'След оборвался.' : `След привёл на счёт ${last.to}.`} ${ending}`);
    const wag = now => {
      if (stopped || now - began > 2600) return stop();
      stand(spot, still.matches ? 20 : Math.sin(now / 60) * 18 + 22);
      requestAnimationFrame(wag);
    };
    requestAnimationFrame(wag);
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    dog.remove();
    svg.classList.remove('running');
    done();
  };
  run();
  return stop;
}
