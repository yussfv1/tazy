// Экран «Граф»: путь денег по делу или соседи одного счёта. Справа карточка того, на что нажали.
import { findAccount } from '../core/search.js';
import { accountGraph, caseGraph, groupGraph, walletGraph } from '../graph/picture.js';
import { layout } from '../graph/layout.js';
import { drawGraph } from '../graph/draw.js';
import { graphPhoto } from '../graph/photo.js';
import { runAlong } from '../dog/run.js';
import { aboutWallet } from '../crypto/words.js';
import { app, find, go, graphTarget, select, walletsOf } from './app.js';
import { card } from './card.js';
import { choice, download, el, fileName, fill } from './dom.js';

// place, left и top: что показано и докуда прокрутили; pressed: на что только что нажали
const view = { neighbours: false, steps: 1, place: '', left: 0, top: 0, pressed: null };
const wide = matchMedia('(min-width: 1181px)'); // карточка стоит рядом с графом, см. graph.css
const SMALLEST = 0.75; // настолько уменьшаем граф, чтобы увидеть его целиком. Мельче подписи уже не прочитать, такой граф прокручиваем
const BARS = 17;       // рамка доски и полоса прокрутки
let stopRun = null, watcher = null;

export function graphScreen() {
  stopRun?.();
  watcher?.disconnect();
  if (!app.result.cases.length && !app.selected && !app.focus) {
    return el('section.page', null,
      el('h1', null, 'Граф'),
      el('p', null, 'Дел пёс не нашёл. Выберите любой счёт в «Рисках», и здесь появятся его связи.'));
  }

  const picture = choosePicture(), focus = app.focus, item = focus.type === 'account' ? null : find(focus);
  const say = el('p.say', { 'aria-live': 'polite' }, item ? 'Нажмите на счёт или на стрелку, и рядом появится объяснение.' : aboutAccount(focus.id));
  const board = el('div.board', { tabindex: 0, role: 'region', 'aria-label': 'Граф, можно прокручивать' });
  const runButton = el('button.main', { type: 'button' });
  const place = `${focus.type} ${focus.id} ${view.neighbours} ${view.steps}`;
  let scene, drawn, zoom = 1;

  const draw = () => {
    stopRun?.();
    scene = layout(picture, Math.max(320, board.clientWidth || 860));
    drawn = drawGraph(scene, { selected: app.selected, focus, onPick: pick });
    fill(board, drawn.svg);
    zoom = shrink(drawn.svg, scene, board);
    const { left, top } = view.place === place ? view : startScroll(picture, scene, focus, board, zoom);
    Object.assign(board, { scrollLeft: left, scrollTop: top });
    view.place = place;
    board.querySelector(`[aria-label="${CSS.escape(view.pressed ?? '')}"]`)?.focus({ preventScroll: true });
    view.pressed = null;
  };
  const setRun = running => { runButton.textContent = running ? 'Остановить' : 'Пустить пса по следу'; };
  runButton.addEventListener('click', () => {
    if (stopRun) return stopRun();
    setRun(true);
    board.scrollIntoView({ block: 'nearest' });
    // граф едет за псом
    const follow = ({ x, y }) => {
      board.scrollLeft = x * zoom - board.clientWidth / 2;
      board.scrollTop = y * zoom - board.clientHeight / 2;
    };
    stopRun = runAlong({
      svg: drawn.svg, scene, parts: drawn.parts, route: picture.route, follow,
      ending: focus.type === 'case' ? item.now.text : '',
      say: text => { say.textContent = text; },
      done: () => { stopRun = null; setRun(false); },
    });
  });
  setRun(false);
  const savePhoto = async () => {
    stopRun?.();
    download(photoName(focus), await graphPhoto(drawn, photoTitle(focus)));
  };
  board.addEventListener('scroll', () => Object.assign(view, { left: board.scrollLeft, top: board.scrollTop }), { passive: true });

  // Рисуем, когда известна ширина, и перерисовываем, когда окно растянули
  let width = 0;
  watcher = new ResizeObserver(() => {
    if (Math.abs(board.clientWidth - width) < 2) return;
    width = board.clientWidth;
    draw();
  });
  watcher.observe(board);

  return el('section.page.graph-page', null,
    el('h1.unseen', null, 'Граф переводов'),
    el('div.toolbar', null, casePicker(focus), accountPicker(focus),
      focus.type === 'case' && setting('Что показать', [{ id: false, title: 'Только дело' }, { id: true, title: 'С соседями' }], 'neighbours'),
      focus.type === 'account' && setting('Сколько шагов', [{ id: 1, title: '1 шаг' }, { id: 2, title: '2 шага' }], 'steps'),
      picture.route.length > 0 && runButton),
    say,
    el('div.split.wide', null,
      el('div.graph-side', null, board, el('div.under-graph', null, legend(picture),
        el('button.link', { type: 'button', onclick: savePhoto, title: 'Этот граф картинкой PNG, для письма или отчёта' }, 'Сохранить картинку'))),
      el('div.card-side', null, card(app.selected ?? focus))));
}

/** Выбор, от которого зависит, сколько соседей на графе. */
const setting = (title, options, key) => choice(title, options, view[key], value => { view[key] = value; go('graph'); });

const photoName = ({ type, id }) => `tazy-${{ case: 'delo-', group: 'gruppa-' }[type] ?? ''}${fileName(id)}.png`;

function photoTitle(focus) {
  if (focus.type === 'account') return `Счёт ${focus.id}, ${app.result.accounts.get(focus.id).role}`;
  const { title, when } = focus.type === 'wallet' ? aboutWallet(find(focus)) : find(focus);
  return `${title}, ${when}`;
}

/** Нажали на счёт или на стрелку. На узком экране карточка лежит под графом, поэтому прокручиваем к ней. */
function pick({ type, id }) {
  view.pressed = document.activeElement?.getAttribute('aria-label');
  select(type, id);
  if (!wide.matches) document.querySelector('.graph-page .card-side')?.scrollIntoView({ behavior: 'smooth' });
}

/** Граф чуть больше доски показываем помельче, зато целиком. Возвращает, во сколько раз уменьшили. */
function shrink(svg, { width, height }, board) {
  if (board.scrollWidth <= board.clientWidth && board.scrollHeight <= board.clientHeight) return 1;
  const shares = [(board.offsetWidth - BARS) / width, (board.offsetHeight - BARS) / height];
  const zoom = Math.min(1, ...shares.filter(share => share >= SMALLEST));
  if (zoom < 1) Object.assign(svg.style, { width: '100%', minWidth: `${Math.floor(width * zoom)}px`, height: `${Math.floor(height * zoom)}px` });
  return zoom;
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

/** Граф строим вокруг дела или счёта. Если выбрали то, чего на нём нет, переезжаем туда. */
function choosePicture() {
  const wanted = app.selected?.id ? app.selected : null;
  if (!app.focus) app.focus = wanted ? graphTarget(wanted) : { type: 'case', id: bestTrail().number };
  let picture = build(app.focus);
  if (wanted && !shows(picture, wanted)) {
    app.focus = graphTarget(wanted);
    picture = build(app.focus);
  }
  return picture;
}

/** С чего начать, если человек ничего не выбрал: самая длинная цепочка, а из равных самая свежая. */
function bestTrail() {
  const chains = app.result.cases.filter(item => item.kind === 'chain').sort((a, b) => b.rows.length - a.rows.length || b.start - a.start);
  return chains[0] ?? app.result.cases[0];
}

const build = focus => ({
  case: () => caseGraph(app.result, find(focus), view.neighbours, walletsOf(find(focus).rows)),
  wallet: () => walletGraph(app.result, find(focus)),
  group: () => groupGraph(app.result, find(focus)),
  account: () => accountGraph(app.result, focus.id, { steps: view.steps, wallets: walletsOf(find(focus).in) }),
})[focus.type]();

function shows(picture, { type, id }) {
  if (type === 'case' || type === 'group') return app.focus.type === type && app.focus.id === id;
  if (type === 'account' || type === 'wallet') return picture.nodes.some(node => node.id === id);
  return picture.links.some(link => link.rows.some(row => row.id === id));
}

function aboutAccount(id) {
  const account = app.result.accounts.get(id);
  return `Счёт ${id}, ${account.role}. Слева те, кто ему платил, справа те, кому платил он.`;
}

const open = (type, id) => go('graph', { focus: { type, id }, selected: { type, id } });

function casePicker(focus) {
  return el('label', null, 'Дело ',
    el('select', { onchange: event => open('case', Number(event.target.value)) },
      focus.type !== 'case' && el('option', { value: '', selected: true, disabled: true },
        focus.type === 'group' ? find(focus).title : focus.type === 'wallet' ? `Кошелёк ${focus.id}` : 'не выбрано'),
      app.result.cases.map(item => el('option', { value: item.number, selected: focus.type === 'case' && focus.id === item.number },
        `${item.score}, ${item.title}, ${item.when}`))));
}

function accountPicker(focus) {
  const accounts = [...app.result.accounts.values()].sort((a, b) => b.risk.score - a.risk.score);
  const input = el('input', {
    list: 'accounts', placeholder: 'Номер счёта', 'aria-label': 'Показать счёт',
    value: focus.type === 'account' ? focus.id : null, autocomplete: 'off',
  });
  const show = () => {
    const id = findAccount(app.result.accounts, input.value);
    if (id) open('account', id);
    else { input.setCustomValidity('Такого счёта в файле нет'); input.reportValidity(); }
  };
  input.addEventListener('input', () => input.setCustomValidity(''));
  return el('form.account-picker', { onsubmit: event => { event.preventDefault(); show(); } },
    el('label', null, 'или счёт ', input), el('button', { type: 'submit' }, 'Показать'),
    el('datalist', { id: 'accounts' },
      accounts.slice(0, 300).map(account => el('option', { value: account.id }, `${account.risk.score}, ${account.role}`))));
}

/** Объясняем только то, что есть на этом графе. */
function legend({ nodes, links }) {
  const has = kind => links.some(kind);
  return el('ul.legend', null,
    el('li', null, el('i.dot.high'), 'высокий риск'),
    el('li', null, el('i.dot.medium'), 'средний'),
    el('li', null, el('i.dot.low'), 'низкий'),
    has(link => link.hot.length && !link.guess && !link.usual) && el('li', null, el('i.trail'), 'след денег'),
    has(link => link.usual) && el('li', null, el('i.trail.usual'), 'обычный перевод'),
    has(link => link.guess) && el('li', null, el('i.trail.guess'), 'похоже, на кошелёк'),
    has(link => link.alarm && !link.hot.length) && el('li', null, el('i.alarm'), 'подозрительный перевод из другого дела'),
    has(link => !link.alarm && !link.hot.length) && el('li', null, el('i.plain'), 'другие переводы'),
    nodes.some(node => node.more) && el('li', null, el('i.dot.rest'), 'ещё счета, красный: среди них опасные'));
}
