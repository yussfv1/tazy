// Пост: пёс на дежурстве. Здесь окошко и решения человека. Слежка за файлом в post-watch.js, показ в post-show.js.
import { standAbove } from '../dog/above.js';
import { rowsOf } from '../dog/alarms.js';
import { canHear } from '../dog/ears.js';
import { eyesText } from '../dog/talk.js';
import { bark } from '../dog/voice.js';
import { dogWindow } from '../dog/window.js';
import { applyRows, go, open, redraw } from './app.js';
import { forgetFile, onOpen, openFile, openHandle } from './files.js';
import { changed, desk, emptyPost, here, nowAt, post, tell } from './desk.js';
import { answer, target } from './dog-answers.js';
import { DEFAULTS, clearSettings, saveSettings } from './dog-settings.js';
import { isMarked, setMark } from './marks.js';
import { pause, stopShow } from './post-show.js';
import { guard, look, stopGuard, watch } from './post-watch.js';
import { app, find } from './state.js';

const PAUSE = 7000; // сколько решение остаётся на экране, чтобы его можно было вернуть

/** Всё, что окошко знает о мире. Берём каждый раз заново, поэтому оно не показывает устаревшее. */
export const data = {
  get file() { return app.file; },
  get result() { return app.result; },
  get watching() { return post.watching; },
  get looking() { return post.looking; },
  get hide() { return post.hide; },
  get canHear() { return canHear(); },
  get trouble() { return post.watching ? post.trouble : ''; },
  get eyes() { return eyesText({ file: app.file, watching: post.watching, looking: post.looking }); },
  isMarked(view) {
    const { type, id } = target(view);
    return isMarked(type, id);
  },
};

export const dog = dogWindow({
  data,
  home,
  on: {
    sniff: answer, ask: text => desk.helper.ask(text), hear: () => desk.helper.hear(), press: pressDog,
    blind: () => look(false), pause, finish: stopShow, file: dropFile,
  },
});
Object.assign(desk, { dog, home });

/** Что показывать, когда человек ничего не спросил. */
function home() {
  const { alarms } = nowAt();
  if (alarms.current) return { kind: 'alarm', alarm: alarms.current, waiting: alarms.waiting };
  if (desk.demo) return { kind: 'quiet', last: desk.demo.last };
  if (post.looking) return { kind: 'seen', ids: post.looking.ids };
  return { kind: 'doze' };
}

export function pressDog(id, view) {
  if (id === 'path') showPath(view);
  if (id === 'trust' || (id === 'mark' && view.kind === 'alarm')) decide(id, view);
  else if (id === 'mark') {
    const { type, id: key } = target(view);
    setMark(type, key, !isMarked(type, key));
    redraw();
  }
  if (id === 'undo') takeBack(view);
  if (id === 'next') { nowAt().alarms.next(); dog.home(); }
  if (id === 'settings') { window.focus(); go('dog'); }
  desk.helper.press(id, view);
}

function showPath(view) {
  applyRows();
  const { type, id } = target(view);
  if (!find({ type, id })) return dog.home(); // файл на диске заменили, и этого в нём больше нет
  if (view.kind === 'alarm') { view.alarm.seen = true; dog.home(); }
  window.focus();
  open(type, id);
}

/** Тревогу закрывает только решение: «Это свои» или «Отметить для проверки». */
function decide(how, view) {
  const place = nowAt(), { alarm } = view, decided = { kind: 'decided', how, alarm };
  applyRows();
  place.alarms.close();
  if (how === 'trust') place.duty.trust(rowsOf(alarm));
  else markAlarm(alarm, true);
  dog.show(decided);
  here().setTimeout(() => { if (dog.view === decided) dog.home(); }, PAUSE);
  redraw();
  tell();
}

function takeBack({ how, alarm }) {
  const place = nowAt();
  if (how === 'trust') place.duty?.distrust(rowsOf(alarm));
  else markAlarm(alarm, false);
  place.alarms.reopen(alarm);
  dog.home();
  redraw();
  tell();
}

function markAlarm(alarm, on) {
  const { type, id } = target({ kind: 'alarm', alarm });
  setMark(type, id, on);
}

/** Поставить пса поверх окон или вернуть на страницу. */
export async function stand(on) {
  if (!on) return desk.above?.close();
  if (desk.above) return;
  desk.above = await standAbove(host => dog.mount(host), () => {
    desk.above = null;
    post.above = false;
    look(false); // окошка нет, значит и глаза закрыты
    if (dog.view.kind === 'decided') dog.home(); // часы окошка остановились вместе с ним
    if (post.watching) guard();
    tell();
  });
  post.above = true;
  if (post.watching) guard();
  else if (app.handle && !desk.real.chosen) await watch(true); // за этим его и поставили. Выключить можно справа
  tell();
}

export function setLimit(limit) {
  post.limit = limit;
  for (const place of [desk.real, desk.demo]) if (place?.duty) place.duty.threshold = limit;
  saveSettings(post);
}

export function setSound(on) {
  post.sound = on;
  if (on) bark();
  saveSettings(post);
}

export function setHide(on) {
  allow({ hide: on });
  dog.refresh();
}

/** Простые разрешения и привычки: микрофон, голос, уведомления. Меняем и сразу запоминаем. */
export function allow(changes) {
  Object.assign(post, changes);
  saveSettings(post);
  changed();
}

/** «Пёс, забудь всё»: закрываем файл, глаза и окошко, стираем настройки. */
export function forget() {
  desk.above?.close();
  Object.assign(post, DEFAULTS);
  clearSettings();
  forgetFile();
}

async function dropFile(event) {
  const [file] = event.dataTransfer.files, item = [...event.dataTransfer.items].find(({ kind }) => kind === 'file');
  const handle = await item?.getAsFileSystemHandle?.().catch(() => null);
  if (handle?.kind === 'file') openHandle(handle, app.tab); else openFile(file, null, app.tab);
}

// Другой файл: прежние тревоги, показ и разрешения к нему не относятся
onOpen(() => {
  look(false);
  stopGuard();
  Object.assign(desk.real, emptyPost());
  post.trouble = '';
  stopShow();
  tell();
});
