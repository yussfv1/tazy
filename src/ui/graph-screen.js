// Экран «Граф»: путь денег по делу или соседи одного счёта. Справа карточка того, на что нажали.
import { accountGraph, caseGraph, groupGraph } from '../graph/picture.js';
import { layout } from '../graph/layout.js';
import { drawGraph } from '../graph/draw.js';
import { runAlong } from '../dog/run.js';
import { app, find, go, select } from './app.js';
import { card } from './card.js';
import { choice, el, fill } from './dom.js';

const view = { neighbours: false, steps: 1, place: '', left: 0 }; // place и left: что показано и докуда прокрутили
let stopRun = null, watcher = null;

export function graphScreen() {
  stopRun?.();
  watcher?.disconnect();
  if (!app.result.cases.length && !app.selected && !app.focus) {
    return el('section.page', null, el('h1', null, 'Граф'), el('p', null, 'Дел пёс не нашёл. Выберите любой счёт в «Рисках», и здесь появятся его связи.'));
  }

  const picture = choosePicture(), focus = app.focus, item = focus.type === 'account' ? null : find(focus);
  const say = el('p.say', { 'aria-live': 'polite' }, item ? 'Нажмите на счёт или на стрелку, и рядом появится объяснение.' : aboutAccount(focus.id));
  const board = el('div.board', { tabindex: 0, role: 'region', 'aria-label': 'Граф, можно прокручивать' });
  const runButton = el('button', { type: 'button' });
  const place = `${focus.type} ${focus.id} ${view.neighbours} ${view.steps}`;
  let scene, drawn;

  const draw = () => {
    stopRun?.();
    scene = layout(picture, Math.max(320, board.clientWidth || 860));
    drawn = drawGraph(scene, { selected: app.selected, focus, onPick: ({ type, id }) => select(type, id) });
    fill(board, drawn.svg);
    board.scrollLeft = view.place === place ? view.left : startScroll(picture, scene, focus, board.clientWidth);
    view.place = place;
  };
  const setRun = running => { runButton.textContent = running ? 'Остановить' : 'Пустить пса по следу'; };
  runButton.addEventListener('click', () => {
    if (stopRun) return stopRun();
    setRun(true);
    const follow = point => { board.scrollLeft = point.x - board.clientWidth / 2; }; // на узком экране граф едет за псом
    stopRun = runAlong({ svg: drawn.svg, scene, parts: drawn.parts, route: picture.route, follow, say: text => { say.textContent = text; }, done: () => { stopRun = null; setRun(false); } });
  });
  setRun(false);
  board.addEventListener('scroll', () => { view.left = board.scrollLeft; }, { passive: true });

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
      focus.type === 'case'
        ? choice('Что показать', [{ id: false, title: 'Только дело' }, { id: true, title: 'С соседями' }], view.neighbours, value => { view.neighbours = value; go('graph'); })
        : focus.type === 'account' && choice('Сколько шагов', [{ id: 1, title: '1 шаг' }, { id: 2, title: '2 шага' }], view.steps, value => { view.steps = value; go('graph'); }),
      picture.route.length > 0 && runButton),
    say,
    el('div.split.wide', null,
      el('div', null, board, legend()),
      el('div.card-side', null, card(app.selected ?? focus))));
}

/** Если граф шире экрана: дело показываем с начала следа, а счёт ставим в середину. */
function startScroll(picture, scene, focus, width) {
  if (picture.shape === 'ring') return (scene.width - width) / 2;
  const x = id => scene.nodes.find(node => node.id === id)?.x ?? 0;
  return focus.type === 'account' ? x(focus.id) - width / 2 : x(picture.route[0]?.from) - 70;
}

/** Граф строим вокруг дела или счёта. Если выбрали то, чего на нём нет, переезжаем туда. */
function choosePicture() {
  const wanted = app.selected?.id ? app.selected : null;
  if (!app.focus) app.focus = target(wanted ?? { type: 'case', id: 1 });
  let picture = build(app.focus);
  if (wanted && !shows(picture, wanted)) {
    app.focus = target(wanted);
    picture = build(app.focus);
  }
  return picture;
}

const build = focus => ({
  case: () => caseGraph(app.result, find(focus), view.neighbours),
  group: () => groupGraph(app.result, find(focus)),
  account: () => accountGraph(app.result, focus.id, view.steps),
})[focus.type]();

function shows(picture, { type, id }) {
  if (type === 'case' || type === 'group') return app.focus.type === type && app.focus.id === id;
  if (type === 'account') return picture.nodes.some(node => node.id === id);
  return picture.links.some(link => link.rows.some(row => row.id === id));
}

function target({ type, id }) {
  if (type !== 'row') return { type, id };
  const row = find({ type, id });
  return row.cases.length ? { type: 'case', id: row.cases[0].number } : { type: 'account', id: row.from };
}

function aboutAccount(id) {
  const account = app.result.accounts.get(id);
  return `Счёт ${id}, ${account.role}. Слева те, кто ему платил, справа те, кому платил он.`;
}

const open = (type, id) => go('graph', { focus: { type, id }, selected: { type, id } });

function casePicker(focus) {
  return el('label', null, 'Дело ',
    el('select', { onchange: event => open('case', Number(event.target.value)) },
      focus.type !== 'case' && el('option', { value: '', selected: true, disabled: true }, focus.type === 'group' ? find(focus).title : 'не выбрано'),
      app.result.cases.map(item => el('option', { value: item.number, selected: focus.type === 'case' && focus.id === item.number }, `${item.score}, ${item.title}, ${item.when}`))));
}

function accountPicker(focus) {
  const accounts = [...app.result.accounts.values()].sort((a, b) => b.risk.score - a.risk.score);
  const input = el('input', { list: 'accounts', placeholder: 'Номер счёта', 'aria-label': 'Показать счёт', value: focus.type === 'account' ? focus.id : null, autocomplete: 'off' });
  const show = () => {
    const id = input.value.trim().toUpperCase();
    if (app.result.accounts.has(id)) open('account', id);
    else { input.setCustomValidity('Такого счёта в файле нет'); input.reportValidity(); }
  };
  input.addEventListener('input', () => input.setCustomValidity(''));
  return el('form.account-picker', { onsubmit: event => { event.preventDefault(); show(); } },
    el('label', null, 'или счёт ', input), el('button', { type: 'submit' }, 'Показать'),
    el('datalist', { id: 'accounts' }, accounts.slice(0, 300).map(account => el('option', { value: account.id }, `${account.risk.score}, ${account.role}`))));
}

const legend = () => el('ul.legend', null,
  el('li', null, el('i.dot.high'), 'высокий риск'), el('li', null, el('i.dot.medium'), 'средний'), el('li', null, el('i.dot.low'), 'низкий'),
  el('li', null, el('i.trail'), 'след денег'), el('li', null, el('i.plain'), 'обычные переводы'));
