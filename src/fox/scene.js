// Сценка над экраном «Проверка»: лиса прячется за сугробом, пёс её ищет.
import { el } from '../ui/dom.js';
import { standing } from '../dog/drawing.js';

const FOX = `
  <path class="fur" d="M-27-12L-25-47Q-14-42-7-29Q0-31 7-29Q14-42 25-47L27-12Q26 6 0 24Q-26 6-27-12Z"/>
  <path class="tip" d="M-25-47Q-19-44-15-39L-25.400-33ZM25-47Q19-44 15-39L25.400-33Z"/>
  <path class="cheek" d="M-27-10Q-14-8-7 4L0 24Q-25 8-27-10ZM27-10Q14-8 7 4L0 24Q25 8 27-10Z"/>
  <path class="eye" d="M-17-9Q-11-14-6-7Q-12-5-17-9ZM17-9Q11-14 6-7Q12-5 17-9Z"/>
  <ellipse class="nose" cx="0" cy="21" rx="4.200" ry="3.200"/>`;

const START = 1092, END = 1196; // откуда пёс бежит и где останавливается
const RUN = 900;

/** found: лису уже нашли, она выглядывает. run: пёс сначала добегает до сугроба. */
export function huntScene({ found, run }) {
  const fox = el('g.fox'), dog = el('g');
  fox.innerHTML = FOX;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const svg = el('svg.hunt-field', { viewBox: '0 0 1440 260', preserveAspectRatio: 'xMaxYMax slice', 'aria-hidden': 'true' },
    el('path.far', { d: 'M0 120Q220 40 470 104T960 78T1440 96V260H0Z' }),
    el('path.near', { d: 'M0 168Q300 104 640 160T1180 138T1440 128V260H0Z' }),
    fox,
    el('path.snow', { d: 'M0 214Q360 186 760 208T1230 196Q1300 150 1372 168T1440 176V260H0Z' }),
    dog);

  const place = (x, phase, speed, tail) => {
    dog.setAttribute('transform', `translate(${x.toFixed(1)} 232) scale(.92)`);
    dog.innerHTML = standing(phase, speed, tail);
  };
  const showFox = () => fox.classList.toggle('out', found);
  if (still || !run) {
    place(found ? END : START, 0, 0, found ? 16 : 0);
    showFox();
    return svg;
  }

  const began = performance.now();
  const tick = now => {
    if (now > began + 100 && !svg.isConnected) return;
    const time = Math.max(0, now - began), part = Math.min(1, time / RUN);
    if (part < 1) place(START - 260 + (END - START + 260) * part, time * 0.015, 1, 0);
    else {
      showFox();
      place(END, 0, 0, 16 + Math.sin(time / 70) * 14);
      if (time > RUN + 2600) return place(END, 0, 0, 16);
    }
    requestAnimationFrame(tick);
  };
  place(START - 260, 0, 1, 0);
  requestAnimationFrame(tick);
  return svg;
}
