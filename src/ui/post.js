// Пост: пёс на дежурстве. Здесь встречаются файл, глаза, показ, голос и окошко, а сами они друг о друге не знают.
import { clock } from '../core/words.js';
import { standAbove } from '../dog/above.js';
import { Alarms } from '../dog/alarms.js';
import { Duty } from '../dog/duty.js';
import { canHear } from '../dog/ears.js';
import { notify } from '../dog/notify.js';
import { ShowClock, pickShow } from '../dog/show.js';
import { eyesText } from '../dog/talk.js';
import { bark } from '../dog/voice.js';
import { pickFile, watchFile } from '../dog/watch-file.js';
import { dogWindow } from '../dog/window.js';
import { lookAtWindow } from '../eyes/look.js';
import { printOf } from '../core/ledger.js';
import { applyRows, connect, forgetFile, go, onOpen, open, openFile, openHandle, redraw, updateRows } from './app.js';
import { answer, target } from './dog-answers.js';
import { DEFAULTS, clearSettings, saveSettings, savedSettings } from './dog-settings.js';
import { isMarked, setMark } from './marks.js';
import { app, find } from './state.js';

const PAUSE = 7000; // сколько решение остаётся на экране, чтобы его можно было вернуть
const FEED = 40;    // сколько последних переводов помнит лента

export const post = { ...savedSettings(), watching: false, looking: null, above: false, showing: false, night: false, trouble: '' }; // night: приложение открыл ночной сторож

let changed = () => {};
/** Зовём, когда у пса что-то поменялось: экран «Дежурство» и меню обновят подписи. */
export const onPost = callback => { changed = callback; };

const real = { alarms: new Alarms(), duty: null, feed: [], fresh: null, chosen: false }; // chosen: человек сам включал или выключал слежку за файлом
let demo = null; // показ идёт отдельно, чтобы его тревоги не смешались с настоящими
let above = null, stopWatching = () => {}, eyes = null;

const nowAt = () => demo ?? real;
const here = () => above ?? window; // чьими часами пользоваться: у свёрнутого сайта они засыпают, у окошка нет
export const waitingAlarms = () => real.alarms.list.length;
/** Последняя тревога, если человек её ещё не решил. */
export const freshAlarm = () => (real.alarms.list.includes(real.fresh) ? real.fresh : null);
/** Переводы, которые пришли при псе, свежие сверху: { row, score, bark } */
export const feed = () => nowAt().feed;

let helper = { ask: () => {}, hear: () => {}, press: () => {}, alarm: () => {} };
/** Разговор и голос живут в chat-bubble.js. Он сам приходит сюда, иначе файлы импортировали бы друг друга по кругу. */
export const onHelper = given => { helper = given; };

/** Всё, что окошко знает о мире. Берём каждый раз заново, поэтому оно не показывает устаревшее. */
export const data = {
  get file() { return app.file; },
  get result() { return app.result; },
  get watching() { return post.watching; },
  get looking() { return post.looking; },
  get hide() { return post.hide; },
  get canHear() { return canHear(); },
  get eyes() { return eyesText({ file: app.file, watching: post.watching, looking: post.looking }); },
  isMarked(view) {
    const { type, id } = target(view);
    return isMarked(type, id);
  },
};

export const dog = dogWindow({
  data, home,
  on: { sniff: answer, ask: text => helper.ask(text), hear: () => helper.hear(), press: pressDog, blind: () => look(false), pause, finish: stopShow, file: dropFile },
});

/** Что показывать, когда человек ничего не спросил. */
function home() {
  const { alarms } = nowAt();
  if (alarms.current) return { kind: 'alarm', alarm: alarms.current, waiting: alarms.waiting };
  if (demo) return { kind: 'quiet', last: demo.last };
  if (post.looking) return { kind: 'seen', ids: post.looking.ids };
  return { kind: 'doze' };
}

/** Пёс учуял странное. */
function raise(place, news) {
  if (!news.length) return;
  place.alarms.add(news);
  place.fresh = news.find(alarm => place.alarms.list.includes(alarm)); // по одному следу могло прийти сразу несколько тревог, осталась одна
  if (place === nowAt()) dog.home();
  if (post.sound) bark();
  helper.alarm(place.fresh);
  if (post.notify && place === real && document.hidden && !above) notify('Опасный перевод', `Риск ${place.fresh.item.score} из 100. Нажмите, и пёс покажет путь денег.`, () => go('dog'));
  tell();
}

/** Запоминаем для ленты, что пёс увидел и что об этом решил. */
function remember(place, rows, news) {
  const barked = new Set(news.map(({ row }) => row.id));
  const seen = rows.map(row => ({ row, score: place.duty.scoreOf(row.id), bark: barked.has(row.id) }));
  place.feed = [...seen.reverse(), ...place.feed].slice(0, FEED);
}

function tell() {
  navigator.setAppBadge?.(waitingAlarms()).catch(() => {}); // у установленного приложения на значке появится число тревог
  changed();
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
  helper.press(id, view);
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
  if (how === 'trust') place.duty.trust(alarm.trail.map(row => row.from));
  else markAlarm(alarm, true);
  dog.show(decided);
  here().setTimeout(() => { if (dog.view === decided) dog.home(); }, PAUSE);
  redraw();
  tell();
}

function takeBack({ how, alarm }) {
  const place = nowAt();
  if (how === 'trust') place.duty?.distrust(alarm.trail.map(row => row.from));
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
  if (!on) return above?.close();
  if (above) return;
  above = await standAbove(host => dog.mount(host), () => {
    above = null;
    post.above = false;
    look(false); // окошка нет, значит и глаза закрыты
    if (dog.view.kind === 'decided') dog.home(); // часы окошка остановились вместе с ним
    if (post.watching) guard();
    tell();
  });
  post.above = true;
  if (post.watching) guard();
  else if (app.handle && !real.chosen) await watch(true); // за этим его и поставили. Выключить можно справа
  tell();
}

/** Следить за новыми строками открытого файла. Если он открыт без доступа к диску, просим выбрать его ещё раз. */
export async function watch(on) {
  post.trouble = '';
  real.chosen = true;
  if (on && !app.handle) {
    const handle = await pickFile().catch(() => null);
    if (handle) await connect(handle, 'dog');
  }
  if (on && app.handle && app.result) {
    real.duty = new Duty(app.result.rows, post.limit);
    post.watching = true;
    guard();
  } else stopGuard();
  dog.home();
  tell();
}

function guard() {
  stopWatching();
  stopWatching = watchFile(app.handle, {
    clock: here(),
    onTrouble: text => { if (post.trouble !== text) { post.trouble = text; changed(); } },
    onRows: rows => {
      const now = new Set(rows.map(printOf)), stays = row => now.has(printOf(row)), old = app.result.rows;
      const before = new Set(old.map(printOf)), came = rows.filter(row => !before.has(printOf(row))), news = real.duty.reread(rows);
      if (came.length) remember(real, came, news);
      post.trouble = '';
      real.alarms.keep(stays);
      if (rows.length !== old.length || !old.every(stays)) updateRows(rows);
      raise(real, news);
      if (!news.length && (dog.view.kind === 'doze' || !old.every(stays))) dog.home(); // часть строк исчезла: вдруг окошко говорит как раз о них
      tell();
    },
  });
}

function stopGuard() {
  stopWatching();
  stopWatching = () => {};
  post.watching = false;
}

/** На время обучения пёс откладывает свои дела. Возвращает функцию, которая вернёт и тревоги, и слежку за файлом. */
export function pausePost() {
  const saved = { ...real }, { watching } = post;
  return () => {
    Object.assign(real, saved);
    if (watching) { post.watching = true; guard(); }
    dog.home();
    tell();
  };
}

/** Показать псу одно окно или закрыть ему глаза. */
export async function look(on) {
  eyes?.stop();
  if (!on) return;
  post.trouble = '';
  try {
    eyes = await lookAtWindow([...app.result.accounts.keys()], {
      clock: here(),
      onSee: ids => {
        if (!post.looking) return;
        post.looking.ids = ids;
        if (['seen', 'doze'].includes(dog.view.kind) && !dog.view.pasted) dog.home();
      },
      onEnd: reason => {
        eyes = post.looking = null;
        const text = reason === 'closed' ? 'Показ окна закончился.' : 'Не получилось разобрать картинку. Покажите окно ещё раз.';
        const next = reason === 'stopped' ? home() : { kind: 'note', title: 'Больше не смотрю', text };
        if (['seen', 'doze'].includes(dog.view.kind)) dog.show(next);
        changed();
      },
    });
    post.looking = { ids: [], title: eyes.title };
    dog.home();
  } catch (problem) {
    if (problem.name !== 'NotAllowedError') post.trouble = problem.message; // NotAllowedError: человек передумал
  }
  changed();
}

/** Показ: пёс проходит через один час из файла, как в жизни. */
export function startShow() {
  const show = pickShow(app.result);
  if (!show) return;
  demo = { alarms: new Alarms(), duty: new Duty(show.past, post.limit), feed: [], last: null };
  const place = demo;
  demo.clock = new ShowClock(show, {
    onTime: (time, part) => dog.strip.set({ time: clock(time), part }),
    onRow: row => {
      place.last = row;
      const news = place.duty.add([row]);
      remember(place, [row], news);
      raise(place, news);
      changed();
      if (!news.length && dog.view.kind === 'quiet') dog.home();
    },
    onEnd: () => dog.strip.set({ button: 'ещё раз' }),
  });
  dog.onFrame = step => place.clock.step(step);
  dog.strip.set({ time: clock(show.from), part: 0, button: 'пауза' });
  post.showing = true;
  dog.home();
  changed();
}

function pause() {
  const { clock: time } = demo;
  if (time.now >= time.to) return startShow();
  time.paused = !time.paused;
  dog.strip.set({ button: time.paused ? 'дальше' : 'пауза' });
}

export function stopShow() {
  demo = null;
  dog.onFrame = null;
  dog.strip.hide();
  post.showing = false;
  dog.home();
  changed();
}

export function setLimit(limit) {
  post.limit = limit;
  for (const place of [real, demo]) if (place?.duty) place.duty.threshold = limit;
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
  above?.close();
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
  Object.assign(real, { alarms: new Alarms(), duty: null, feed: [], fresh: null, chosen: false });
  post.trouble = '';
  stopShow();
  tell();
});
