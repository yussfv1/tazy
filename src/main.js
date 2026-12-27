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
import { el, fill, keepFocus } from './ui/dom.js';
import { face } from './dog/face.js';

const SCREENS = {
  data: { title: 'Данные', draw: dataScreen },
  risks: { title: 'Риски', draw: risksScreen, needsFile: true },
  graph: { title: 'Граф', draw: graphScreen, needsFile: true },
  dog: { title: 'Пёс', draw: dogScreen },
  check: { title: 'Проверка', draw: checkScreen },
  rules: { title: 'Как считает', draw: rulesScreen },
};

const header = document.getElementById('header'), main = document.getElementById('main');

const tabs = el('nav', { 'aria-label': 'Экраны' }), corner = el('div.corner');
fill(header, el('a.brand', { href: '#data', onclick: open('data') }, face(), 'Тазы'), tabs, corner);

function open(tab) {
  return event => { event.preventDefault(); go(tab); };
}

function drawTabs() {
  fill(tabs, Object.entries(SCREENS).map(([id, { title, needsFile }]) => {
    if (needsFile && !app.result) return el('span', { title: 'Сначала откройте файл' }, title);
    const alarms = id === 'dog' && waitingAlarms();
    return el('a', { href: `#${id}`, 'aria-current': app.tab === id ? 'page' : null, onclick: open(id) },
      title,
      alarms > 0 && el('span.alarms', { title: 'Тревоги ждут решения' }, String(alarms)));
  }));
}

let shown = {}; // какой экран и какая карточка были до этого
onChange(() => {
  const { title, draw } = SCREENS[app.tab], active = document.activeElement;
  const sameTab = shown.tab === app.tab, sameCard = sameTab && shown.card === JSON.stringify(app.selected);
  const scroll = sameCard && main.querySelector('.card-side')?.scrollTop;
  document.title = app.tab === 'data' ? 'Тазы' : `${title}, Тазы`;
  document.body.classList.toggle('busy', app.busy);
  drawTabs();
  tabs.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  const place = !sameTab ? null : active?.closest?.('.list') ? '.list [aria-current]' : !sameCard && active?.closest?.('.card') ? '.card' : null;
  const show = () => fill(main, app.busy ? el('p.busy-text', { role: 'status' }, 'Пёс читает файл…') : draw());
  if (sameTab && !place) keepFocus(main, show); else show();
  if (place) main.querySelector(place)?.focus({ preventScroll: true });
  if (!sameTab) window.scrollTo(0, 0);
  if (scroll) main.querySelector('.card-side').scrollTop = scroll;
  shown = { tab: app.tab, card: JSON.stringify(app.selected) };
});

onPost(() => {
  drawTabs();
  if (app.tab === 'dog') refreshDogScreen();
});

window.addEventListener('popstate', event => openFromAddress(event.state));

// Отметки живут только в этой вкладке. Если они не попали в отчёт, перед закрытием браузер переспросит
window.addEventListener('beforeunload', event => { if (app.marked.size && !app.saved) event.preventDefault(); });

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
