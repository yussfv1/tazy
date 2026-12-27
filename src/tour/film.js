// Вступление: короткий ролик, который рисуется прямо на странице. Листается, как истории в телефоне: щелчком,
// стрелками или кнопками.
import { el, fill } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { logo } from '../ui/shell.js';
import { drawFrame } from './film-draw.js';
import { SCENES, STARTS } from './film-text.js';

const END = STARTS.at(-1), LAST = SCENES.length - 1;

/** actions: кнопки в конце, [{ title, main, onclick }]. onClose зовём, когда ролик закрыли любым способом. */
export function playFilm(story, { actions, onClose }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let time = 0, scene = -1, paused = still, over = false, before = 0;
  const canvas = el('canvas', { 'aria-hidden': 'true' }), pen = canvas.getContext('2d');
  const bars = SCENES.map(() => el('i')), title = el('h2', { id: 'film-title' }), text = el('p', { id: 'film-text' });
  const words = el('div.film-words', { 'aria-live': 'polite' }, title, text), foot = el('footer');
  const round = (name, label, onclick) => el('button.icon.quiet',
    { type: 'button', 'aria-label': label, onclick },
    icon(name));
  const hold = round('stop', 'Остановить', () => { paused = !paused; drawHold(); });
  const drawHold = () => {
    fill(hold, icon(paused ? 'play' : 'pause'));
    hold.setAttribute('aria-label', paused ? 'Продолжить' : 'Остановить');
  };
  const steps = [round('back', 'Назад', () => turn(-1)), hold, round('next', 'Дальше', () => turn(1))];
  const film = el('section.film',
    {
      role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'film-title', 'aria-describedby': 'film-text',
      tabindex: -1, onkeydown: keys,
    },
    el('div.film-bars', { 'aria-hidden': 'true' }, bars.map(bar => el('span', null, bar))),
    el('header', null, el('span.brand', null, logo(), 'Тазы'),
      el('button.quiet', { type: 'button', onclick: () => close() }, 'Пропустить')),
    el('div.film-stage', { onclick: event => turn(event.clientX < innerWidth / 3 ? -1 : 1) }, canvas), words, foot);

  /** Сцена сменилась: новые слова и кнопки под ними. */
  function enter(next) {
    scene = next;
    fill(title, SCENES[scene].title);
    fill(text, SCENES[scene].text);
    words.getAnimations().forEach(animation => animation.cancel());
    if (!still)
      words.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], {
        duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)',
      });
    film.classList.toggle('last', scene === LAST);
    if (scene < LAST) {
      if (hold.isConnected) return; // кнопки те же, и клавиатура остаётся на той, которую нажали
      fill(foot, steps);
      return film.focus({ preventScroll: true });
    }
    fill(foot,
      actions.map(action => el('button',
        { type: 'button', class: action.main ? 'main' : '', onclick: () => { close(); action.onclick(); } },
        action.title)));
    foot.firstChild.focus({ preventScroll: true });
  }

  const turn = step => {
    const next = Math.max(0, Math.min(LAST, scene + step));
    time = STARTS[next];
    if (still) time = STARTS[next + 1] - 0.05; // без движения показываем, чем сцена кончилась
    enter(next);
  };

  function keys(event) {
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowRight') turn(1);
    if (event.key === 'ArrowLeft') turn(-1);
    if (event.key === ' ' && event.target.tagName !== 'BUTTON') { event.preventDefault(); hold.click(); }
  }

  const styles = getComputedStyle(document.documentElement);
  const known = { font: getComputedStyle(document.body).fontFamily };
  const color = name => (known[name] ??= styles.getPropertyValue(name).trim());
  function frame(now) {
    if (over) return;
    requestAnimationFrame(frame);
    const step = Math.min(100, now - (before || now)) / 1000; // вкладку свернули: ролик не перескакивает вперёд
    before = now;
    if (!paused) time = Math.min(END - 0.01 + (scene === LAST ? 1e6 : 0), time + step);
    const at = Math.min(LAST, STARTS.findLastIndex(start => start <= time));
    if (at !== scene && !still) enter(at);
    bars.forEach((bar, i) => {
      bar.style.transform = `scaleX(${Math.max(0, Math.min(1, (time - STARTS[i]) / SCENES[i].time)).toFixed(3)})`;
    });
    const { clientWidth: W, clientHeight: H } = canvas, scale = Math.min(2, devicePixelRatio);
    if (canvas.width !== Math.round(W * scale) || canvas.height !== Math.round(H * scale))
      Object.assign(canvas, { width: Math.round(W * scale), height: Math.round(H * scale) });
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    drawFrame(pen, { W, H }, time, story, color);
  }

  const page = [document.getElementById('rail'), document.getElementById('main')];
  function close() {
    if (over) return;
    over = true;
    film.remove();
    for (const node of page) node.inert = false;
    onClose();
  }

  for (const node of page) node.inert = true; // пока идёт ролик, с клавиатуры на страницу под ним не попасть
  document.body.append(film);
  drawHold();
  turn(0);
  film.focus();
  requestAnimationFrame(frame);
  return { close, seek(seconds) { time = seconds; paused = true; }, get time() { return time; } };
}
