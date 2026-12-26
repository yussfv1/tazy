// Начало приложения: шапка, переключение экранов, перетаскивание файла.
import { app, go, onChange, openFile, openFromAddress, openHandle } from './ui/app.js';
import { onPost, waitingAlarms } from './ui/post.js';
import { dataScreen } from './ui/data-screen.js';
import { risksScreen } from './ui/risks-screen.js';
import { graphScreen } from './ui/graph-screen.js';
import { checkScreen } from './ui/check-screen.js';
import { dogScreen, refreshDogScreen } from './ui/dog-screen.js';
import { rulesScreen } from './ui/rules-screen.js';
import { installButton, prepareInstall } from './ui/install.js';
import { el, fill } from './ui/dom.js';
import { standing } from './dog/drawing.js';

const SCREENS = {
  data: { title: 'Данные', draw: dataScreen },
  risks: { title: 'Риски', draw: risksScreen, needsFile: true },
  graph: { title: 'Граф', draw: graphScreen, needsFile: true },
  dog: { title: 'Пёс', draw: dogScreen },
  check: { title: 'Проверка', draw: checkScreen },
  rules: { title: 'Как считает', draw: rulesScreen },
};

const header = document.getElementById('header'), main = document.getElementById('main');

const logo = el('svg.logo', { viewBox: '24 -122 78 62', 'aria-hidden': 'true' });
logo.innerHTML = standing();
const tabs = el('nav', { 'aria-label': 'Экраны' }), corner = el('div.corner');
fill(header, el('a.brand', { href: '#data', onclick: open('data') }, logo, 'Тазы'), tabs, corner);

function open(tab) {
  return event => { event.preventDefault(); go(tab); };
}

function drawTabs() {
  fill(tabs, Object.entries(SCREENS).map(([id, { title, needsFile }]) => {
    if (needsFile && !app.result) return el('span', { title: 'Сначала откройте файл' }, title);
    const alarms = id === 'dog' && waitingAlarms();
    return el('a', { href: `#${id}`, 'aria-current': app.tab === id ? 'page' : null, onclick: open(id) }, title, alarms > 0 && el('span.alarms', { title: 'Тревоги ждут решения' }, String(alarms)));
  }));
}

let shown = null;
onChange(() => {
  const fromList = document.activeElement?.closest?.('.list') !== null && document.activeElement !== document.body;
  const { title, draw } = SCREENS[app.tab];
  document.title = app.tab === 'data' ? 'Тазы' : `${title}, Тазы`;
  document.body.classList.toggle('busy', app.busy);
  drawTabs();
  tabs.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  fill(main, app.busy ? el('p.busy-text', { role: 'status' }, 'Пёс читает файл…') : draw());
  if (shown !== app.tab) window.scrollTo(0, 0);
  else if (fromList) main.querySelector('.list [aria-current]')?.focus({ preventScroll: true });
  shown = app.tab;
});

onPost(() => {
  drawTabs();
  if (app.tab === 'dog') refreshDogScreen();
});

window.addEventListener('popstate', event => openFromAddress(event.state));

// Файл можно бросить на любой экран
document.addEventListener('dragover', event => event.preventDefault());
document.addEventListener('drop', async event => {
  event.preventDefault();
  const [file] = event.dataTransfer.files, item = [...event.dataTransfer.items].find(({ kind }) => kind === 'file');
  if (!file) return;
  const handle = await item?.getAsFileSystemHandle?.().catch(() => null);
  if (handle?.kind === 'file') openHandle(handle); else openFile(file);
});

prepareInstall(() => fill(corner, installButton()));

openFromAddress(history.state?.selected ? null : history.state);
