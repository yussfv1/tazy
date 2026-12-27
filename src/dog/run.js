// Пёс бежит по следу: от первого перевода к последнему, а граф загорается за ним.
import { arrow } from '../graph/picture.js';
import { after, clock, money } from '../core/words.js';
import { el } from '../ui/dom.js';
import { curveLength, pointAt } from '../graph/curve.js';
import { dog, gallop } from './drawing.js';

const SCALE = 0.46;
const LIFT = 4;               // бежит чуть выше стрелки, чтобы под лапами было видно след
const SPEED = 0.26;           // пикселей за миллисекунду
const STRIDE = 0.02;          // сколько фаз галопа за миллисекунду
const REST = 460;             // остановка у счёта, чтобы успеть прочитать
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(done => setTimeout(done, ms));

/**
 * route: переводы по порядку; parts: нарисованные части из drawGraph; say(text): строка над графом;
 * follow(point): где сейчас пёс, чтобы экран ехал за ним; ending: что стало с деньгами.
 * Возвращает функцию «стоп». Если пёс добежал сам, он и его следы остаются на графе.
 */
export function runAlong({ svg, scene, parts, route, ending, say, follow, done }) {
  let stopped = false;
  const curves = new Map(scene.links.map(link => [link.key, link.curve]));
  // отдыхает пёс на самом кружке: так он не закрывает суммы на стрелках
  const tops = new Map(scene.nodes.map(({ id, x, y, r }) => [id, { x, y: y - r + LIFT }]));
  const steps = route.map(row => ({ row, key: arrow(row.from, row.to) })).filter(step => curves.has(step.key));
  const hurry = Math.max(1, steps.length / 7); // длинное дело проходим быстрее
  const runner = el('g.runner', { 'aria-hidden': 'true' });
  svg.querySelector('.runner')?.remove(); // бежит не первый раз: прежние следы стираем
  for (const node of svg.querySelectorAll('.lit, .on')) node.classList.remove('lit', 'on');
  svg.classList.remove('walked');
  svg.append(runner);
  svg.classList.add('running');
  let phase = 0, facing = 1;

  const stand = (point, picture) => {
    runner.setAttribute('transform',
      `translate(${point.x.toFixed(1)} ${(point.y - LIFT).toFixed(1)}) scale(${facing * SCALE} ${SCALE})`);
    runner.innerHTML = picture;
    follow(point);
  };
  const move = (from, to, at, time, onPart = () => {}) => new Promise(finish => {
    let start = 0, before = 0;
    const tick = now => {
      if (stopped) return finish();
      start ||= now;
      const part = Math.min(1, (now - start) / time);
      phase += Math.min(60, now - (before || now)) * STRIDE;
      before = now;
      if (Math.abs(to.x - from.x) > 4) facing = to.x > from.x ? 1 : -1;
      stand(at(part), gallop(phase));
      onPart(part);
      if (part < 1) requestAnimationFrame(tick); else finish();
    };
    requestAnimationFrame(tick);
  });
  const light = id => parts.nodes.get(id)?.classList.add('lit');
  /** Коротко перебежать по прямой: со счёта на след и обратно. */
  const step = (from, to) => (
    still.matches
      ? null
      : move(from, to,
        t => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }),
        Math.min(260, 60 + Math.hypot(to.x - from.x, to.y - from.y) * 2) / hurry));

  const run = async () => {
    let place = null;
    for (const { row, key } of steps) {
      if (stopped) break;
      const curve = curves.get(key);
      const start = curve[0];
      const end = curve[3];
      const prints = [...parts.links.get(key).querySelectorAll('.prints path')];
      if (place) await step(place, start);
      light(row.from);
      say(row.wallet
        ? `${clock(row.time)}. Почти столько же, ${money(row.amount)}, ${after(row.delay)} пришло на кошелёк ${row.to}.`
        : `${clock(row.time)}. Со счёта ${row.from} ушло ${money(row.amount)} на ${row.to}.`);
      // отпечатки остаются за псом
      const press = part => prints.forEach((print, i) => {
        if ((i + 0.5) / prints.length <= part) print.classList.add('on');
      });
      if (still.matches) { await wait(900 / hurry); press(1); }
      else await move(start, end, t => pointAt(curve, t), Math.max(420, curveLength(curve) / SPEED) / hurry, press);
      if (stopped) break;
      parts.links.get(key).classList.add('lit');
      light(row.to);
      place = tops.get(row.to);
      await step(end, place);
      if (!stopped) stand(place, dog('stand', { tail: 8 }));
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
      if (stopped || now - began > 2600) return stop(true);
      stand(spot, dog('stand', { tail: still.matches ? 16 : Math.sin(now / 60) * 14 + 14 }));
      requestAnimationFrame(wag);
    };
    requestAnimationFrame(wag);
  };

  const stop = (arrived = false) => {
    if (stopped) return;
    stopped = true;
    svg.classList.remove('running');
    if (arrived) svg.classList.add('walked'); else runner.remove();
    done();
  };
  run();
  return stop;
}
