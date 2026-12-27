// Столбцы графа слева направо: один столбец это один шаг денег. Только числа, без страницы.
import { captionWidth, idHalf, roleHalf, roleWidth, sumWidth } from './labels.js';

export const SIDE = 56;                // от крайнего столбца до края рисунка
// расстояние между столбцами. bare: на стрелках нет сумм, wide: стрелки наклонные или рядом с временем ещё и дата
const STEP = { bare: 88, min: 118, wide: 138, max: 290 };
const BESIDE = 48;                     // сумма над ровной стрелкой не касается кружков по бокам
const WIDER = 1.25;                    // настолько граф может быть шире доски: экран покажет его чуть мельче
const WALLET = 60;                     // к кошельку сходится много стрелок, поэтому он стоит дальше
const DATE = 16;                       // место для даты над началом следа
export const SIZE = {                  // радиус кружка и сколько места ему нужно сверху и снизу, вместе с подписью
  // most: до какого размера кружок растёт на свободном месте, label: сколько места оставить подписи
  main: { r: 25, up: 33, down: 73, most: 32, label: 88 },
  dense: { r: 17, up: 23, down: 33 },  // когда в столбце много счетов
  calm: { r: 16, up: 22, down: 36 },
};
// подпись сбоку: кружки стоят ещё теснее
const TIGHT = { main: { r: 17, up: 21, down: 21 }, calm: { r: 15, up: 18, down: 18 } };
const NEAR = { above: -96, below: 122, outer: 96, spread: 48, stagger: 28, air: 3 }; // соседи рядом со своим счётом

/**
 * words: что написано у каждой стрелки. most: столбцы выше этого ставим теснее, чтобы граф и объяснение под ним
 * помещались на один экран
 */
export function columns({ nodes, links }, width, { words, most }) {
  const inColumn = nodes.filter(node => node.place === 'main' || node.place === 'calm');
  const layers = [...new Set(inColumn.map(node => node.layer))].sort((a, b) => a - b);
  const column = layer => inColumn.filter(node => node.layer === layer);
  const far = nodes.some(node => node.wallet && links.filter(link => link.to === node.id).length > 1) ? WALLET : 0;
  const date = nodes.some(node => node.date) ? DATE : 0;
  const wide = layers.slice(1, -1).some(layer => column(layer).length > 1)
    || [...words.values()].some(([, when = '']) => when.length > 5);
  const near = nearby(nodes, layers);
  const { before, after, aside, least } = margins(nodes, [column(layers[0]), column(layers.at(-1))], {
    width: width - far, steps: layers.length - 1, links, words, most: date ? Infinity : most,
    step: Math.max(wide ? STEP.wide : STEP.min, wide ? 0 : BESIDE + sumWidth(words), near.step), near,
  });
  const step = clamp((width - before - after - far) / Math.max(1, layers.length - 1), least, Math.max(STEP.max, least));
  const long = step * (layers.length - 1) + far;
  const total = Math.max(width, long + before + after);
  const left = before + (total - long - before - after) / 2;
  // рядом нет чужих счетов, кружки можно сделать крупнее
  const roomy = inColumn.length === nodes.length && inColumn.every(node => node.place === 'main');
  const r = roomy ? clamp((step - SIZE.main.label) / 2, SIZE.main.r, SIZE.main.most) : SIZE.main.r;
  const more = r - SIZE.main.r;
  const placed = new Map();

  // Сначала середина, потом края: тогда к каждому столбцу уже известно, где стоят его соседи
  for (const layer of [...layers].sort((a, b) => Math.abs(a) - Math.abs(b))) {
    const list = order(column(layer), node => {
      const known = links.map(link => (
        link.from === node.id ? link.to : link.to === node.id ? link.from : null))
        .filter(id => placed.has(id));
      return average(known.map(id => placed.get(id).y));
    });
    const dense = list.filter(node => node.place === 'main').length > 7 || heightOf(list) > most * 1.6;
    const sizes = list.map(node => (
      aside.has(node.id)
        ? TIGHT[node.place]
        : node.place === 'calm'
        ? SIZE.calm
        : dense
        ? SIZE.dense
        : { r, up: SIZE.main.up + more + date, down: SIZE.main.down + more }));
    const spots = sizes.map((size, i) => sum(sizes.slice(0, i).map(({ up, down }) => up + down)) + size.up);
    const middle = (spots[0] + spots.at(-1)) / 2;
    list.forEach((node, i) => placed.set(node.id, {
      ...node,
      dense,
      ...aside.get(node.id),
      r: sizes[i].r,
      x: left + layers.indexOf(layer) * step + (node.wallet ? far : 0),
      y: spots[i] - middle,
    }));
  }

  for (const node of nodes) {
    if (placed.has(node.id)) continue;
    const parent = placed.get(node.parent);
    const family = nodes.filter(other => other.parent === node.parent && other.place === node.place);
    const i = family.indexOf(node), offset = (i - (family.length - 1) / 2) * near.spread;
    const lower = i % 2 ? NEAR.stagger : 0; // через одного ставим дальше, чтобы номера не слиплись
    placed.set(node.id, node.place === 'outer'
      ? { ...node, r: SIZE.calm.r, x: parent.x + node.side * NEAR.outer, y: parent.y }
      : {
        ...node,
        r: SIZE.calm.r,
        x: parent.x + offset,
        y: parent.y + NEAR[node.place] + (node.place === 'above' ? -lower : lower),
      });
  }
  return { nodes: [...placed.values()], width: total };
}

/**
 * Соседи рядом со счётом дела. spread: на сколько их раздвинуть, чтобы длинный номер не лёг на соседний кружок.
 * step: на сколько раздвинуть сами столбцы, если соседи есть у двух счетов подряд или рядом высокий столбец. side:
 * сколько им нужно до края.
 */
function nearby(nodes, layers) {
  const own = nodes.filter(node => ['above', 'below'].includes(node.place)), half = Math.max(0, ...own.map(idHalf));
  const spread = Math.max(NEAR.spread, half + SIZE.calm.r + NEAR.air);
  const wide = (layer, place) => own.filter(node => node.layer === layer && node.place === place).length - 1;
  const steps = layers.slice(1).flatMap((layer, i) => ['above', 'below'].map(place => {
    const [left, right] = [wide(layers[i], place), wide(layer, place)];
    if (left >= 0 && right >= 0) return (left + right) / 2 * spread + half * 2 + NEAR.air;
    // соседи одного счёта встают вровень с кружками высокого столбца
    const tall = nodes.filter(node => node.place === 'main' && node.layer === (left < 0 ? layers[i] : layer));
    if (tall.length < 2 || Math.max(left, right) < 0) return 0;
    return Math.max(left, right) / 2 * spread
      + half
      + Math.max(...tall.map(node => Math.max(idHalf(node), roleHalf(node))));
  }));
  const edges = [layers[0], layers.at(-1)].flatMap(layer => ['above', 'below'].map(place => wide(layer, place)));
  return { spread, step: Math.max(0, ...steps), side: Math.max(0, ...edges) / 2 * spread + half + NEAR.air };
}

/**
 * Поля по бокам. Если крайний столбец не помещается по высоте, подписи в нём пишем сбоку от кружков. Узко: пишем
 * короче, без роли и времени.
 * aside: у кого подпись слева (aside −1), у кого справа (1). dense: роль не пишем, short: и время тоже.
 */
function margins(nodes, edges, { width, steps, links, words, most, step, near }) {
  const has = place => nodes.some(node => node.place === place);
  const role = Math.max(...edges.flat().map(roleWidth)) / 2 + 4;
  const side = Math.max(role, near.side,
    SIDE + (has('outer') ? NEAR.outer : has('above') || has('below') ? near.spread - 6 : 0));
  const tall = steps > 0 && !has('outer') && edges.some(list => heightOf(list) > most);
  for (const short of tall ? [false, true] : []) {
    const aside = new Map(), [before, after] = edges.map((list, i) => {
      if (list.length < 3) return side;
      // одна роль на всех: повторять её незачем
      const main = list.filter(node => node.place === 'main');
      const dense = short || (main.length > 1 && new Set(main.map(node => node.role)).size === 1);
      const captions = list.map(node => ({ ...node, aside: i ? 1 : -1, dense, short }));
      for (const node of captions) aside.set(node.id, { aside: node.aside, dense, short });
      return Math.max(...captions.map(node =>
        TIGHT[node.place].r
          + 14
          + captionWidth(node,
            words.get(links.find(link => link.hot.length && [link.from, link.to].includes(node.id))?.key))));
    });
    // все суммы ушли к номерам счетов
    const bare = steps === 1 || (steps === 2 && edges.every(([{ id }]) => aside.has(id)));
    const least = bare ? Math.max(STEP.bare, near.step) : step;
    if ((width * WIDER - before - after) / steps >= least) return { before, after, aside, least };
  }
  return { before: side, after: side, aside: new Map(), least: step };
}

const heightOf = list => sum(list.map(node => SIZE[node.place].up + SIZE[node.place].down));

/**
 * Счета из дела в середине столбца, спокойные поровну сверху и снизу. На втором шаге все стоят напротив
 * своего соседа.
 */
function order(list, near) {
  if (Math.abs(list[0].layer) > 1) return [...list].sort((a, b) => near(a) - near(b));
  const main = list.filter(node => node.place === 'main').sort((a, b) => near(a) - near(b));
  const calm = list.filter(node => node.place === 'calm'), half = calm.length >> 1;
  return [...calm.slice(0, half), ...main, ...calm.slice(half)];
}

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const sum = list => list.reduce((all, value) => all + value, 0);
const average = list => (list.length ? sum(list) / list.length : 0);
