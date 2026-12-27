// Дорожка из переводов: пёс бежит по ним и лает там, где почуял неладное. Не почуял, добегает до конца и ложится.
import { dog, gallop } from '../dog/drawing.js';
import { drawing, el } from './dom.js';

const BOX = '-72 -126 144 130', TIME = [700, 1900], STRIDE = 0.02; // время бега от короткого пути до длинного, мс, и фаз галопа за миллисекунду

/** count: сколько переводов в схеме, stop: на каком по счёту залаял или null. Возвращает { node, run(), finish() } */
export function race(count, stop) {
  const steps = Array.from({ length: count }, () => el('i')), runner = drawing(gallop(0), BOX, 'svg.racer');
  const node = el(
    'div.race', { role: 'img', 'aria-label': stop === null ? 'Пёс пробежал мимо' : `Пёс залаял на ${stop + 1}-м переводе из ${count}` }, runner,
    el('div.race-way', null, steps)
  );
  const at = (stop ?? count - 1) + 0.5;

  const stand = place => {
    runner.style.left = `${place / count * 100}%`;
    steps.forEach((step, i) => step.classList.toggle('on', i + 0.5 <= place));
  };
  const finish = () => {
    stand(at);
    runner.innerHTML = dog(stop === null ? 'rest' : 'bark');
    if (stop !== null) steps[stop].classList.add('caught');
  };
  const run = () => new Promise(done => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return done(); }
    const time = TIME[0] + (TIME[1] - TIME[0]) * (at / count);
    let began = 0;
    const step = now => {
      began ||= now;
      const part = Math.min(1, (now - began) / time);
      stand(at * part);
      runner.innerHTML = gallop((now - began) * STRIDE);
      if (part < 1 && node.isConnected) return requestAnimationFrame(step);
      finish();
      done();
    };
    requestAnimationFrame(step);
  });
  return { node, run, finish };
}
