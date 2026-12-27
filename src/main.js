// Начало приложения: панель слева, переключение экранов, перетаскивание файла.
import { onChange, openFromAddress, redraw } from './ui/app.js';
import { closeError, onLosingMarks, openFile, openHandle } from './ui/files.js';
import { ask } from './ui/ask.js';
import { app } from './ui/state.js';
import { onPost } from './ui/desk.js';
import { listPane, markedWords } from './ui/list-pane.js';
import { dangerScreen } from './ui/danger-screen.js';
import { detail } from './ui/detail.js';
import { rowsScreen } from './ui/rows-screen.js';
import { checkScreen } from './ui/check-screen.js';
import { trickScreen } from './ui/trick-screen.js';
import { dogScreen, refreshDogScreen } from './ui/dog-screen.js';
import { refreshAlarm } from './ui/alarm-note.js';
import { rulesScreen } from './ui/rules-screen.js';
import { errorBox, reading, welcome } from './ui/welcome.js';
import { install, prepareInstall } from './ui/install.js';
import { drawRail } from './ui/shell.js';
import { needsFile, titleOf } from './ui/titles.js';
import { onChat, refreshChat } from './ui/chat.js';
import { setDoors } from './ui/chat-do.js';
import { heed, onVoice, voice } from './ui/chat-voice.js';
import { startBubble } from './ui/chat-bubble.js';
import { joinGuard } from './ui/guard-link.js';
import { prepareEars } from './dog/ears.js';
import { icon } from './ui/icons.js';
import { el, fill, keepFocus, narrow, shown } from './ui/dom.js';
import { openReport } from './report/open.js';
import { firstTime, startTour } from './tour/tour.js';

const SCREENS = {
  cases: work, danger: dangerScreen, accounts: work, rows: rowsScreen, dog: dogScreen, check: checkScreen,
  trick: trickScreen, rules: rulesScreen,
};
const rail = document.getElementById('rail');
const main = document.getElementById('main');
const doors = () => ({ onTour: startTour, install: install() });

/** Дела и счета: слева список, справа то, что в нём выбрано. */
function work() {
  const marked = markedWords();
  return el('div.work', { class: app.inside ? 'inside' : '' }, listPane(), detail(), marked && el(
    'div.marked-bar',
    { 'data-tour': 'report' },
    el('span', null, 'Отмечено: ', el('b', null, marked)),
    el('button.main', { type: 'button', onclick: openReport }, icon('report'), 'Отчёт')));
}

const screen = () => {
  if (app.busy) return reading();
  if (!app.result && needsFile(app.tab)) return welcome(doors());
  return [
    app.error
      && el('div.notice', null, errorBox(),
        el('button.icon.quiet', { type: 'button', 'aria-label': 'Закрыть', onclick: closeError }, icon('close'))),
    SCREENS[app.tab](),
  ];
};

let before = {}; // что было на экране до этого
onChange(part => {
  if (part === 'detail') { // поменялась только правая половина
    main.querySelector('.detail').replaceWith(detail());
    shown();
    before.focus = JSON.stringify(app.focus);
    return;
  }
  const { tab, inside } = app;
  const focus = JSON.stringify(app.focus);
  const sameTab = before.tab === tab;
  const same = sameTab && before.focus === focus;
  const opened = inside && !before.inside;
  const scroll = same && main.querySelector('.detail, .page')?.scrollTop;
  document.title = app.result ? `${titleOf(tab)}, Тазы` : 'Тазы';
  document.body.classList.toggle('bare', !app.result && needsFile(tab));
  refreshRail();
  const show = () => { fill(main, screen()); shown(); };
  if (sameTab) keepFocus(main, show); else show();
  const page = main.querySelector('.detail, .page');
  if (scroll && page) page.scrollTop = scroll;
  if (opened && narrow()) page?.focus({ preventScroll: true });
  before = { tab, focus, inside };
});

const refreshRail = () => keepFocus(rail, () => drawRail(rail, doors()));
onPost(() => {
  heed(); // микрофон могли запретить, пока пёс слушал
  refreshRail();
  refreshChat();
  refreshAlarm();
  if (app.tab === 'dog') refreshDogScreen();
});
onChat(refreshRail);
let hears = false; // микрофон рядом со «Спросить» показывает, что пёс слушает
onVoice(() => { if (hears !== voice.listening) { hears = voice.listening; refreshRail(); } });
startBubble();

window.addEventListener('popstate', event => openFromAddress(event.state));

onLosingMarks(async () => {
  const answer = await ask('Отметки сотрутся', `Отмечено: ${markedWords()}. Если отчёт уже сохранён, можно продолжать.`,
    [
      { id: '', title: 'Отмена' }, { id: 'go', title: 'Стереть и продолжить' },
      { id: 'report', title: 'Сначала отчёт', main: true },
    ]);
  if (answer === 'report') openReport();
  return answer === 'go';
});

// Отметки живут только в этой вкладке. Сохранили ли PDF, браузер не говорит, поэтому перед закрытием он
// переспросит. С нашим
// примером терять нечего
window.addEventListener('beforeunload', event => {
  if (app.marked.size && !app.example) event.preventDefault();
});

// Файл можно бросить на любой экран
let inside = 0;
const hover = step => { inside = Math.max(0, inside + step); document.body.classList.toggle('dropping', inside > 0); };
document.addEventListener('dragenter', event => { if (event.dataTransfer.types.includes('Files')) hover(1); });
document.addEventListener('dragleave', event => { if (event.dataTransfer.types.includes('Files')) hover(-1); });
document.addEventListener('dragover', event => event.preventDefault());
document.addEventListener('drop', async event => {
  event.preventDefault();
  hover(-Infinity);
  const [file] = event.dataTransfer.files, item = [...event.dataTransfer.items].find(({ kind }) => kind === 'file');
  if (!file) return;
  const handle = await item?.getAsFileSystemHandle?.().catch(() => null);
  if (handle?.kind === 'file') openHandle(handle); else openFile(file);
});

setDoors({ tour: startTour, install });
prepareEars();
prepareInstall(redraw);
openFromAddress(history.state);
joinGuard().then(joined => { if (!joined && firstTime()) startTour(); });
