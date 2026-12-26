// Снежное поле на первом экране. Пёс спит, а когда над страницей несут файл, встаёт и машет хвостом.
import { el } from '../ui/dom.js';
import { lying, standing } from './drawing.js';

const WIDTH = 1440, HEIGHT = 560;
const still = matchMedia('(prefers-reduced-motion: reduce)');

export function meadow() {
  const dog = el('g', { transform: 'translate(1090 470) scale(2.1)' });
  const sleep = el('g', { class: 'zzz' });
  const scene = el('svg.meadow', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'xMaxYMax slice', 'aria-hidden': 'true' },
    el('defs', null, el('linearGradient', { id: 'sky', x1: 0, y1: 0, x2: 0, y2: 1 },
      el('stop', { offset: 0, class: 'sky-top' }), el('stop', { offset: 0.75, class: 'sky-bottom' }))),
    el('rect', { width: WIDTH, height: HEIGHT, fill: 'url(#sky)' }),
    el('circle', { cx: 1290, cy: 92, r: 40, class: 'sun' }),
    el('path', { class: 'hill far', d: 'M0 372C180 270 330 300 520 336C690 240 850 232 1010 318C1160 262 1300 256 1440 312V560H0Z' }),
    el('path', { class: 'hill near', d: 'M0 420C260 352 480 396 700 386C960 330 1200 392 1440 352V560H0Z' }),
    el('path', { class: 'snow', d: 'M0 470C300 420 620 462 900 430C1120 408 1290 420 1440 410V560H0Z' }),
    el('path', { class: 'drift', d: 'M0 540C320 506 600 548 880 526C1100 510 1290 530 1440 512V560H0Z' }),
    trail(), dog, sleep);

  let awake = false, frame = 0;
  const paint = now => {
    if (!scene.isConnected && frame > 1) return; // экран сменили, рисовать больше некому
    frame++;
    const calm = still.matches;
    dog.innerHTML = awake ? standing(0, 0, calm ? 20 : Math.sin(now / 60) * 18 + 22, 14) : lying(calm ? 0 : Math.sin(now / 900));
    sleep.innerHTML = awake || calm ? '' : [0, 1, 2].map(i => {
      const part = (now / 3000 + i / 3) % 1;
      return `<text x="${1290 + part * 46}" y="${400 - part * 80}" font-size="${20 + part * 18}" opacity="${Math.sin(part * Math.PI).toFixed(2)}">z</text>`;
    }).join('');
    if (!calm || frame < 3) requestAnimationFrame(paint);
  };
  requestAnimationFrame(paint);

  return { node: scene, wake: on => { if (awake !== on) { awake = on; if (still.matches) requestAnimationFrame(paint); } } };
}

/** Лисий след уходит за холм. Пёс его ещё не заметил. */
function trail() {
  const prints = [];
  for (let i = 0; i < 26; i++) {
    const part = i / 25, x = 640 + part * 300 + Math.sin(part * 7) * 26, y = 540 - part * 128, size = 6.4 - part * 4.4;
    prints.push(el('ellipse', { cx: (x + (i % 2 ? size : -size)).toFixed(1), cy: y.toFixed(1), rx: size.toFixed(1), ry: (size * 0.62).toFixed(1) }));
  }
  return el('g', { class: 'prints' }, prints);
}
