// Ведёт по настоящему экрану: подсвечивает одно место, рядом ставит карточку с псом и не даёт нажать мимо.
import { el, fill } from '../ui/dom.js';
import { hound } from '../ui/hound.js';
import { icon } from '../ui/icons.js';

const AIR = 6, GAP = 18, EDGE = 12; // рамка вокруг места, от неё до карточки, от карточки до края окна
const BLOCKED = [
  'pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'keydown', 'dragenter', 'dragover',
  'drop',
];
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/**
 * steps: [{ title, text, task, target, press, before(), act(), done(), quiet(), pose, extra }]
 * target: что подсветить (селектор), task: что человеку сделать самому, press: куда нажать, если это не всё
 * подсвеченное место,
 * done(): сделал ли он это, act(): сделать за него, quiet(): на экране идёт то, что не надо закрывать карточкой,
 * around: что ещё не закрывать карточкой (селектор). alone: без пса на карточке, он уже есть на экране.
 * actions у последнего шага: [{ title, main, onclick, more }]. more: дальше будет ещё одна часть, onEnd(true).
 */
export function coach(steps, { onEnd }) {
  let index = -1, over = false, seen = '', settled = 0;
  // двойной щелчок не должен перескочить через шаг
  const once = action => () => { if (performance.now() > settled) action(); };
  const hole = el('div.hole');
  const ring = el('div.ring');
  const card = el('section.coach', {
    role: 'dialog', 'aria-labelledby': 'coach-title', 'aria-describedby': 'coach-text', tabindex: -1,
  });
  const box = el('div.tour', null, hole, ring, card);
  const find = () => (steps[index].target ? document.querySelector(steps[index].target) : null);
  /** Куда человеку нажать. null: сейчас нажимать нечего. */
  const button = () => {
    const { task, press, target, quiet } = steps[index];
    return task && !quiet?.() ? document.querySelector(press ?? target) : null;
  };

  /** Кнопка последнего шага. */
  const finish = ({ title, main, onclick, more }) => el('button',
    { type: 'button', class: main ? 'main' : '', onclick: once(() => { end(Boolean(more)); onclick?.(); }) },
    title);

  function show(next) {
    index = next;
    const step = steps[index], last = index === steps.length - 1;
    step.before?.();
    fill(card,
      !step.alone && hound(step.pose ?? 'sit'),
      el('header', null,
        el('span', null, last ? 'Готово' : `${index + 1} из ${steps.length - 1}`),
        !last && el('button.link', { type: 'button', onclick: () => end() }, 'Пропустить')),
      el('h2', { id: 'coach-title' }, step.title),
      el('div',
        { id: 'coach-text' },
        step.text && el('p', null, step.text),
        step.extra?.(),
        step.task && el('p.task', null, icon('tap'), step.task)),
      el('footer', null, last ? step.actions.map(finish) : [
        index > 0 && el('button.quiet', { type: 'button', onclick: once(() => show(index - 1)) }, 'Назад'),
        el('button',
          {
            type: 'button',
            class: step.task ? '' : 'main',
            onclick: once(() => (step.act ? step.act() : show(index + 1))),
          },
          step.task ? 'Сделать за меня' : 'Дальше')]));
    box.classList.toggle('whole', !step.target);
    seen = '';
    settled = performance.now() + 320;
    requestAnimationFrame(() => {
      const target = find(), rect = target?.getBoundingClientRect();
      if (rect && (rect.top < 0 || rect.bottom > innerHeight || rect.height < innerHeight * 0.6))
        target.scrollIntoView({ block: 'center', inline: 'nearest' });
      card.querySelector('footer button:last-child')?.focus({ preventScroll: true });
    });
  }

  function frame(now) {
    if (over) return;
    requestAnimationFrame(frame);
    const step = steps[index];
    if (step.done?.()) return show(index + 1);
    card.classList.toggle('away', Boolean(step.quiet?.()));
    const target = find(), rect = target?.getBoundingClientRect(), { innerWidth: W, innerHeight: H } = window;
    const press = button()?.getBoundingClientRect();
    const sides = box => (box ? [box.left, box.top, box.width, box.height] : []);
    const mark = [...sides(rect), ...sides(press), card.offsetHeight, W, H].map(Math.round).join();
    if (mark === seen) return;
    seen = mark;
    box.classList.toggle('moving', now < settled); // к новому месту едем плавно, а за прокруткой идём сразу
    ring.hidden = !press;
    if (press)
      Object.assign(ring.style, {
        left: `${press.left - AIR}px`, top: `${press.top - AIR}px`, width: `${press.width + AIR * 2}px`,
        height: `${press.height + AIR * 2}px`,
      });
    const frameOf = rect => rect
      && {
        left: Math.max(0, rect.left - AIR), top: Math.max(0, rect.top - AIR), right: Math.min(W, rect.right + AIR),
        bottom: Math.min(H, rect.bottom + AIR),
      };
    place(frameOf(rect), frameOf(document.querySelector(step.around)?.getBoundingClientRect() ?? rect), W, H);
  }

  /**
   * Подсвечиваем spot, а карточку ставим рядом с around: с той стороны, где есть место. Пёс на ней смотрит
   * на подсвеченное.
   */
  function place(spot, around, W, H) {
    // сверху на карточке сидит пёс
    const w = card.offsetWidth, h = card.offsetHeight, head = steps[index].alone ? EDGE : 74;
    if (!spot) {
      Object.assign(hole.style, { left: `${W / 2}px`, top: `${H / 2}px`, width: 0, height: 0 });
      return Object.assign(card.style, { left: `${(W - w) / 2}px`, top: `${Math.max(head, (H - h) / 2)}px` });
    }
    Object.assign(hole.style, {
      left: `${spot.left}px`, top: `${spot.top}px`, width: `${spot.right - spot.left}px`,
      height: `${spot.bottom - spot.top}px`,
    });
    const x = clamp((spot.left + spot.right - w) / 2, EDGE, W - w - EDGE);
    const y = clamp((spot.top + spot.bottom - h) / 2, head, H - h - EDGE);
    const sides = [
      { room: W - around.right - w - GAP, left: around.right + GAP, top: y, look: 'left' },
      { room: around.left - w - GAP, left: around.left - w - GAP, top: y, look: 'right' },
      { room: H - around.bottom - h - GAP - head, left: x, top: around.bottom + GAP + head - 10, look: 'left' },
      { room: around.top - h - GAP - head, left: x, top: around.top - h - GAP, look: 'left' },
    ];
    const free = sides.find(({ room }) => room >= EDGE), best = free ?? { left: W - w - EDGE, top: H - h - EDGE };
    card.dataset.look = best.look ?? 'none'; // места рядом нет, карточка легла поверх: пёс закрыл бы ещё больше
    Object.assign(card.style, { left: `${best.left}px`, top: `${best.top}px` });
  }

  /** Пока идёт обучение, работают только карточка и подсвеченное место. */
  function guard(event) {
    if (event.type.startsWith('dr')) return stop(event); // чужой файл посреди урока его сломает
    if (card.contains(event.target)) return event.type === 'keydown' && keys(event);
    const free = button()?.contains(event.target);
    if (event.type === 'keydown') {
      if (!free || event.key === 'Tab' || event.key === 'Escape') keys(event);
      if (free && ['Enter', ' '].includes(event.key)) return;
    }
    else if (free) return;
    if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
    stop(event);
    // нажали мимо: показываем, где нужно
    if (event.type === 'click')
      (ring.hidden ? card : ring).animate([{ scale: 1 }, { scale: 1.06 }, { scale: 1 }], { duration: 300 });
  }

  const stop = event => { event.preventDefault(); event.stopImmediatePropagation(); };

  function keys(event) {
    if (event.key === 'Escape') return end();
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const list = [button(), ...card.querySelectorAll('button')].filter(Boolean);
    const at = list.indexOf(document.activeElement);
    list[(at + (event.shiftKey ? -1 : 1) + list.length) % list.length].focus({ preventScroll: true });
  }

  /** more: человек хочет ещё одну часть. */
  function end(more = false) {
    if (over) return;
    over = true;
    for (const type of BLOCKED) window.removeEventListener(type, guard, true);
    window.removeEventListener('popstate', again);
    box.remove();
    onEnd(more);
  }

  const again = () => show(index); // нажали «Назад» в браузере: возвращаем экран, на котором идёт шаг
  for (const type of BLOCKED) window.addEventListener(type, guard, true);
  window.addEventListener('popstate', again);
  document.body.append(box);
  show(0);
  requestAnimationFrame(frame);
  return { end, get step() { return index; } };
}
