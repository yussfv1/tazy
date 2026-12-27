// Пёс бежит по следу: от первого перевода к последнему, а граф загорается за ним.
import { after, clock, money } from '../core/words.js';
import { el } from '../ui/dom.js';
import { curveLength, pointAt } from '../graph/curve.js';
import { standing } from './drawing.js';

const SCALE = 0.52;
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
  const steps = route.map(row => ({ row, key: `${row.from} ${row.to}` })).filter(step => curves.has(step.key));
  const hurry = Math.max(1, steps.length / 7); // длинное дело проходим быстрее
  const dog = el('g.runner', { 'aria-hidden': 'true' });
  svg.append(dog);
  svg.classList.add('running');
  let phase = 0, facing = 1;

  const stand = (point, tail = 0) => {
    dog.setAttribute('transform', `translate(${point.x.toFixed(1)} ${(point.y - 20).toFixed(1)}) scale(${facing * SCALE} ${SCALE})`);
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

  const run = async () => {
    let place = null;
    for (const { row, key } of steps) {
      if (stopped) break;
      const curve = curves.get(key), start = curve[0], end = curve[3];
      if (place && Math.hypot(place.x - start.x, place.y - start.y) > 80 && !still.matches) {
        const from = place;
        await move(from, start, t => ({ x: from.x + (start.x - from.x) * t, y: from.y + (start.y - from.y) * t }), 260 / hurry);
      }
      light(row.from);
      say(row.wallet
        ? `${clock(row.time)}. Почти столько же, ${money(row.amount)}, ${after(row.delay)} пришло на кошелёк ${row.to}.`
        : `${clock(row.time)}. Со счёта ${row.from} ушло ${money(row.amount)} на ${row.to}.`);
      if (still.matches) await wait(900 / hurry);
      else await move(start, end, t => pointAt(curve, t), Math.max(380, curveLength(curve) / SPEED) / hurry);
      if (stopped) break;
      parts.links.get(key).classList.add('lit');
      light(row.to);
      place = end;
      stand(end, 6);
      await wait(REST / hurry);
    }
    if (!stopped) finishRun();
  };

  const finishRun = () => {
    const last = steps.at(-1).row, spot = curves.get(steps.at(-1).key)[3], began = performance.now();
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
