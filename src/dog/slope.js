// Порог тревоги. Каждая точка под чертой это дело из файла, стоит под своей оценкой. Видно, на какие дела пёс залает, а какие проспит.
import { plural } from '../core/words.js';
import { el, fill } from '../ui/dom.js';
import { standing } from './drawing.js';

const FROM = 40, TO = 95;
const deals = count => plural(count, 'дело', 'дела', 'дел');

export function slope({ cases, limit, onChange }) {
  const place = score => `calc(13px + (100% - 26px) * ${((score - FROM) / (TO - FROM)).toFixed(4)})`;
  const heights = new Map();
  const dots = [...cases].sort((a, b) => a.score - b.score).map(({ score, title }) => {
    const level = heights.get(score) ?? 0;
    heights.set(score, level + 1);
    return { score, node: el('i', { title: `${score}, ${title}`, style: `left:${place(score)};--n:${level}` }) };
  });
  const step = Math.min(11, 108 / Math.max(1, ...heights.values())); // если дел с одной оценкой много, точки стоят теснее
  const dog = el('svg.guard', { viewBox: '-70 -122 172 126', 'aria-hidden': 'true' });
  const value = el('output', null), about = el('p.hint');
  const input = el('input', {
    type: 'range', min: FROM, max: TO, step: 1, value: limit, 'aria-label': 'С какой оценки лаять',
    oninput: () => update(Number(input.value)),
  });
  dog.innerHTML = standing(0, 0, 6, 14);

  function update(next) {
    const loud = cases.filter(item => item.score >= next).length, quiet = cases.length - loud;
    value.textContent = String(next);
    ground.style.setProperty('--at', place(next - 0.5));
    dog.style.left = `max(-8px, ${place(next)} - 89px)`;
    for (const dot of dots) dot.node.className = dot.score >= next ? 'loud' : '';
    fill(about, !loud ? 'В этом файле пёс не залает ни разу. Все дела останутся на вкладке «Риски».'
      : !quiet ? `Пёс залает на все ${deals(cases.length)} из этого файла.`
        : `Пёс залает на ${deals(loud)} из ${cases.length}. `
          + `${quiet === 1 ? 'Ещё одно останется' : `Остальные ${quiet} останутся`} на вкладке «Риски».`);
    onChange(next);
  }

  const ground = el('div.ground', { 'aria-hidden': 'true', style: `--step:${step.toFixed(1)}px` }, dots.map(dot => dot.node));
  const node = el('div.slope', null,
    el('p.slope-title', null, el('label', null, 'Лаять, если оценка дела от '), value),
    el('div.hill', null, dog, ground, input),
    el('div.scale', { 'aria-hidden': 'true' }, [40, 50, 60, 70, 80, 90].map(score => el('span', { style: `left:${place(score)}` }, String(score))),
      el('em', { style: `left:calc(${place(40)} - 9px)` }, 'средний риск'), el('em', { style: `left:calc(${place(70)} - 9px)` }, 'высокий риск')),
    about);
  update(limit);
  return node;
}
