// Путь денег: граф дела или соседи одного счёта. Над ним строка, где пёс рассказывает, что видит.
import { accountGraph, caseGraph, groupGraph, walletGraph } from '../graph/picture.js';
import { layout } from '../graph/layout.js';
import { drawGraph } from '../graph/draw.js';
import { graphPhoto } from '../graph/photo.js';
import { runAlong } from '../dog/run.js';
import { redraw, select, walletsOf } from './app.js';
import { onOpen } from './files.js';
import { app, find } from './state.js';
import { choice, download, el, fileName, fill, whenShown } from './dom.js';
import { icon } from './icons.js';

// настолько уменьшаем граф, чтобы увидеть его целиком. Мельче подписи уже не прочитать
const SMALLEST = { width: 0.75, height: 0.92 };
const DESK = { width: 840, height: 330 }; // доска на обычном ноутбуке. Если она больше, граф тоже рисуем крупнее
const LARGEST = 1.5;
// place, left и top: что показано и докуда прокрутили
const view = { neighbours: false, steps: 1, place: '', left: 0, top: 0, pressed: null };
onOpen(() => { Object.assign(view, { neighbours: false, steps: 1 }); });
let stopRun = null, watcher = null, ready = null;

/** story: что написано над графом, пока пёс не бежит. title: подпись под сохранённой картинкой. */
export function graphPane({ story, title }) {
  stopRun?.();
  watcher?.disconnect();
  const { focus } = app, picture = build(focus), item = focus.type === 'case' ? find(focus) : null;
  const say = el('p.say', { 'aria-live': 'polite' }, story);
  const board = el('div.board', { tabindex: 0, role: 'region', 'aria-label': 'Граф, можно прокручивать' });
  const place = `${focus.type} ${focus.id} ${view.neighbours} ${view.steps}`;
  let scene, drawn, zoom = 1, size = '';

  const draw = () => {
    stopRun?.();
    fill(board); // у пустой доски высота такая, какая свободна на первом экране
    // на телефоне доска одной высоты
    const { clientWidth: width, clientHeight: height } = board;
    const half = Math.round(innerHeight / 2);
    const fixed = getComputedStyle(board).flexGrow === '0';
    const grow = Math.min(LARGEST, Math.max(1, Math.min(width / DESK.width, height / DESK.height)));
    const plan = room => layout(picture, Math.max(320, room), {
      least: Math.max(180, height / grow), most: half / grow,
    });
    const scaleOf = ({ width: long, height: tall }) => Math.min(grow,
      Math.max(SMALLEST.width, width / long),
      Math.max(SMALLEST.height, (fixed ? height : Math.max(height, half)) / tall));
    scene = plan(width / grow);
    zoom = scaleOf(scene);
    // граф высокий и стал мельче: по бокам освободилось место, раздвигаем столбцы
    if (zoom < grow) { scene = plan(width / zoom); zoom = scaleOf(scene); }
    drawn = drawGraph(scene, { selected: app.selected, focus, onPick: pick });
    fill(board, drawn.svg);
    if (zoom !== 1)
      Object.assign(drawn.svg.style, {
        width: `${Math.floor(scene.width * zoom)}px`, height: `${Math.floor(scene.height * zoom)}px`,
      });
    const { left, top } = view.place === place ? view : startScroll(picture, scene, focus, board, zoom);
    Object.assign(board, { scrollLeft: left, scrollTop: top });
    view.place = place;
    board.querySelector(`[aria-label="${CSS.escape(view.pressed ?? '')}"]`)?.focus({ preventScroll: true });
    view.pressed = null;
  };

  const button = el('button', {
    type: 'button', 'data-tour': 'run', onclick: () => { if (stopRun) stopRun(); else run(); },
  });
  const setRun = running => fill(button, icon(running ? 'stop' : 'play'),
    running ? 'Остановить' : 'Пустить пса по следу');
  const run = () => new Promise(finish => {
    setRun(true);
    say.style.minHeight = `${say.offsetHeight}px`; // слова пса короче рассказа, и без этого граф подпрыгнул бы
    // граф едет за псом
    const follow = ({ x, y }) => Object.assign(board, {
      scrollLeft: x * zoom - board.clientWidth / 2, scrollTop: y * zoom - board.clientHeight / 2,
    });
    stopRun = runAlong({
      svg: drawn.svg, scene, parts: drawn.parts, route: picture.route, ending: item?.now.text ?? '', follow,
      say: text => { say.textContent = text; }, done: () => { stopRun = null; setRun(false); finish(); },
    });
  });
  setRun(false);
  ready = { photo: async () => { stopRun?.(); download(photoName(focus), await graphPhoto(drawn, title)); } };

  board.addEventListener('scroll', () => Object.assign(view, { left: board.scrollLeft, top: board.scrollTop }), {
    passive: true,
  });
  const sizes = () => `${board.clientWidth >> 1} ${board.clientHeight >> 1} ${innerHeight}`;
  const fit = () => {
    if (sizes() === size || !board.clientWidth || stopRun) return; // пёс бежит: граф у него из-под лап не выдёргиваем
    const page = board.closest('.detail'), scroll = page.scrollTop;
    draw();
    page.scrollTop = scroll;
    size = sizes();
  };
  // Рисуем, как только доска встала на страницу и у неё есть размер. Перерисовываем, когда окно растянули
  whenShown(fit);
  watcher = new ResizeObserver(() => requestAnimationFrame(fit));
  watcher.observe(board);

  const change = next => { Object.assign(view, next); redraw(); };
  return el('section.graph-pane', { 'data-tour': 'graph' },
    el('div.graph-bar', null, say, el('div.graph-tools', null,
      focus.type === 'case'
        && choice('Что показать',
          [{ id: false, title: 'Дело' }, { id: true, title: 'С соседями' }],
          view.neighbours,
          neighbours => change({ neighbours })),
      focus.type === 'account'
        && choice('Сколько шагов',
          [{ id: 1, title: '1 шаг' }, { id: 2, title: '2 шага' }],
          view.steps,
          steps => change({ steps })),
      picture.route.length > 0 && button)),
    board, legend(picture));
}

/** Сохранить граф, который сейчас на экране, картинкой. */
export const savePhoto = () => ready?.photo();

const photoName = ({ type, id }) => `tazy-${{ case: 'delo-', group: 'gruppa-' }[type] ?? ''}${fileName(id)}.png`;

/** Нажали на счёт или на стрелку. Ещё раз на то же самое: снова всё дело. */
function pick(target) {
  view.pressed = document.activeElement?.getAttribute('aria-label');
  const { selected, focus } = app, same = other => other?.type === target.type && other.id === target.id;
  select(same(selected) || same(focus) ? null : target);
}

/** Если граф не влез: дело показываем с начала следа, а выбранный счёт ставим в середину. */
function startScroll(picture, scene, focus, { clientWidth: width, clientHeight: height }, zoom) {
  const spot = id => {
    const { x, y } = scene.nodes.find(node => node.id === id) ?? { x: 0, y: 0 };
    return { x: x * zoom, y: y * zoom };
  };
  if (focus.type === 'account') return { left: spot(focus.id).x - width / 2, top: spot(focus.id).y - height / 2 };
  if (focus.type === 'wallet') return { left: scene.width, top: spot(focus.id).y - height / 2 };
  if (picture.shape === 'ring') return { left: (scene.width * zoom - width) / 2, top: 0 };
  const start = spot(picture.route[0]?.from);
  return { left: start.x - 70, top: scene.height * zoom > height ? start.y - height / 2 : 0 };
}

const build = focus => ({
  case: () => caseGraph(app.result, find(focus), view.neighbours, walletsOf(find(focus).rows)),
  wallet: () => walletGraph(app.result, find(focus)),
  group: () => groupGraph(app.result, find(focus)),
  account: () => accountGraph(app.result, focus.id, { steps: view.steps, wallets: walletsOf(find(focus).in) }),
})[focus.type]();

/** Объясняем только то, что есть на этом графе. */
function legend({ nodes, links }) {
  const has = kind => links.some(kind);
  return el('ul.legend', null,
    el('li', null, el('i.dot.high'), 'высокий риск'), el('li', null, el('i.dot.medium'), 'средний'),
    el('li', null, el('i.dot.low'), 'низкий'),
    has(link => link.usual) && el('li', null, el('i.line.usual'), 'обычный перевод'),
    has(link => link.guess) && el('li', null, el('i.line.guess'), 'похоже, на кошелёк'),
    has(link => link.alarm && !link.hot.length) && el('li', null, el('i.line.alarm'), 'из другого дела'),
    has(link => !link.alarm && !link.hot.length) && el('li', null, el('i.line'), 'другие переводы'),
    nodes.some(node => node.more) && el('li', null, el('i.dot.rest'), 'ещё счета'));
}
