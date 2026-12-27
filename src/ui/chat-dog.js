// Пёс над чатом: ждёт, слушает или говорит. По нему видно, включён ли микрофон.
import { dog } from '../dog/drawing.js';
import { drawing } from './dom.js';

const BOX = '-72 -126 144 130', FRAME = 90;
const POSES = {
  waits: () => dog('sit'),
  listens: now => dog('sit', { tail: Math.sin(now / 240) * 8 + 8 }),
  talks: now => dog(Math.sin(now / 95) + Math.sin(now / 41) > 0.35 ? 'bark' : 'stand', { tail: Math.sin(now / 260) * 6 + 6 }),
};

export function chatDog() {
  const node = drawing(dog('sit'), BOX, 'svg.dog-art'), still = matchMedia('(prefers-reduced-motion: reduce)');
  let state = 'waits', timer = 0;
  const step = () => { node.innerHTML = POSES[state](still.matches ? 0 : performance.now()); };
  return {
    node,
    /** state: waits, listens или talks */
    set(next) {
      if (next === state) return;
      state = next;
      clearInterval(timer);
      step();
      if (state !== 'waits' && !still.matches) timer = setInterval(step, FRAME);
    },
  };
}
