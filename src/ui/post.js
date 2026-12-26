// Пост: пёс на дежурстве. Здесь встречаются файл, глаза, показ, голос и окошко, а сами они друг о друге не знают.
import { app, applyRows, find, forgetFile, go, isMarked, onOpen, openFile, openHandle, redraw, setMark, updateRows } from './app.js';
import { clock } from '../core/words.js';
import { standAbove } from '../dog/above.js';
import { Alarms } from '../dog/alarms.js';
import { Duty } from '../dog/duty.js';
import { ShowClock, pickShow } from '../dog/show.js';
import { sniff } from '../dog/sniff.js';
import { eyesText } from '../dog/talk.js';
import { bark } from '../dog/voice.js';
import { pickFile, watchFile } from '../dog/watch-file.js';
import { dogWindow } from '../dog/window.js';
import { lookAtWindow } from '../eyes/look.js';

const DEFAULTS = { limit: 70, sound: false, hide: false }; // с какой оценки лаять, лаять ли вслух, прятать ли суммы и номера
const STORE = 'tazy-pes'; // в браузере храним только эти три настройки, данных там нет
const PAUSE = 7000;       // сколько решение остаётся на экране, чтобы его можно было вернуть

export const post = { ...DEFAULTS, ...saved(), watching: false, looking: null, above: false, showing: false, trouble: '' };

let changed = () => {};
/** Зовём, когда у пса что-то поменялось: экран «Пёс» и вкладки обновят подписи. */
export const onPost = callback => { changed = callback; };

const real = { alarms: new Alarms(), duty: null };
let demo = null; // показ идёт отдельно, чтобы его тревоги не смешались с настоящими
let above = null, stopWatching = () => {}, eyes = null;

const nowAt = () => demo ?? real;
const here = () => above ?? window; // чьими часами пользоваться: у свёрнутого сайта они засыпают, у окошка нет
export const waitingAlarms = () => real.alarms.list.length;

/** Всё, что окошко знает о мире. Берём каждый раз заново, поэтому оно не показывает устаревшее. */
export const data = {
  get file() { return app.file; },
  get result() { return app.result; },
  get watching() { return post.watching; },
  get looking() { return post.looking; },
  get hide() { return post.hide; },
  get eyes() { return eyesText({ file: app.file, watching: post.watching, looking: post.looking }); },
  isMarked: view => { const { type, id } = target(view); return isMarked(type, id); },
};

export const dog = dogWindow({ data, home, on: { ask, press, blind: () => look(false), pause, finish: stopShow, file: dropFile } });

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
  if (place === nowAt()) dog.home();
  if (post.sound) bark();
  tell();
}

function tell() {
  navigator.setAppBadge?.(waitingAlarms()).catch(() => {}); // у установленного приложения на значке появится число тревог
  changed();
}

/** Человек вставил текст. Отвечаем только про номера из открытого файла. */
function ask(text) {
  const { accounts, rows, strangers } = sniff(text, app.result), [row] = rows;
  if (rows.length === 1 && accounts.every(id => id === row.from || id === row.to)) return { kind: 'row', id: row.id };
  const ids = [...new Set([...accounts, ...rows.flatMap(item => [item.from, item.to])])];
  if (ids.length > 1) return { kind: 'seen', ids, pasted: true };
  if (ids.length) return { kind: 'account', id: ids[0] };
  return { kind: 'missing', text: strangers[0] ?? null }; // чужой текст на экран не выводим: вдруг человек случайно вставил пароль
}

/** О чём сейчас говорит окошко: дело, перевод или счёт в приложении. */
function target(view) {
  if (view.kind !== 'alarm') return { type: view.kind, id: view.id };
  const ids = new Set(view.alarm.item.rows.map(row => row.id)), { row } = view.alarm;
  const item = app.result.cases.find(({ rows }) => rows.some(({ id }) => ids.has(id)));
  if (item) return { type: 'case', id: item.number };
  return find({ type: 'row', id: row.id }) ? { type: 'row', id: row.id } : { type: 'account', id: row.from };
}

function press(id, view) {
  if (id === 'path') showPath(view);
  if (id === 'mark' && view.kind !== 'alarm') { const { type, id: key } = target(view); setMark(type, key, !isMarked(type, key)); redraw(); }
  if (id === 'trust' || (id === 'mark' && view.kind === 'alarm')) decide(id, view);
  if (id === 'undo') takeBack(view);
  if (id === 'next') { nowAt().alarms.next(); dog.home(); }
  if (id === 'settings') { window.focus(); go('dog'); }
}

function showPath(view) {
  applyRows();
  const about = target(view), focus = about.type === 'row' ? (find(about).cases.length ? { type: 'case', id: find(about).cases[0].number } : { type: 'account', id: find(about).from }) : about;
  if (view.kind === 'alarm') { view.alarm.seen = true; dog.home(); }
  window.focus();
  go('graph', { focus, selected: about });
}

/** Тревогу закрывает только решение: «Это свои» или «Отметить для проверки». */
function decide(how, view) {
  const place = nowAt(), { alarm } = view, decided = { kind: 'decided', how, alarm };
  applyRows();
  place.alarms.close();
  if (how === 'trust') place.duty.trust(alarm.trail.map(row => row.from));
  else { const { type, id } = target(view); setMark(type, id, true); }
  dog.show(decided);
  here().setTimeout(() => { if (dog.view === decided) dog.home(); }, PAUSE);
  redraw();
  tell();
}

function takeBack({ how, alarm }) {
  const place = nowAt();
  if (how === 'trust') place.duty?.distrust(alarm.trail.map(row => row.from));
  else { const { type, id } = target({ kind: 'alarm', alarm }); setMark(type, id, false); }
  place.alarms.reopen(alarm);
  dog.home();
  redraw();
  tell();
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
  tell();
}

/** Следить за новыми строками открытого файла. Если он открыт без доступа к диску, просим выбрать его ещё раз. */
export async function watch(on) {
  post.trouble = '';
  if (on && !app.handle) {
    const handle = await pickFile().catch(() => null);
    if (handle) await openHandle(handle, 'dog');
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
    onTrouble: text => { post.trouble = text; changed(); },
    onRows: rows => {
      post.trouble = '';
      const news = real.duty.add(rows);
      if (rows.length !== app.result.rows.length) updateRows(rows);
      raise(real, news);
      if (!news.length && dog.view.kind === 'doze') dog.refresh();
    },
  });
}

function stopGuard() {
  stopWatching();
  stopWatching = () => {};
  post.watching = false;
}

/** Показать псу одно окно или закрыть ему глаза. */
export async function look(on) {
  eyes?.stop();
  if (!on) return;
  post.trouble = '';
  try {
    eyes = await lookAtWindow([...app.result.accounts.keys()], {
      clock: here(),
      onSee: ids => { if (!post.looking) return; post.looking.ids = ids; if (['seen', 'doze'].includes(dog.view.kind) && !dog.view.pasted) dog.home(); },
      onEnd: reason => {
        eyes = post.looking = null;
        if (['seen', 'doze'].includes(dog.view.kind)) dog.show(reason === 'stopped' ? home() : { kind: 'note', title: 'Больше не смотрю', text: reason === 'closed' ? 'Показ окна закончился.' : 'Не получилось разобрать картинку. Покажите окно ещё раз.' });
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
  demo = { alarms: new Alarms(), duty: new Duty(show.past, post.limit), last: null };
  const place = demo;
  demo.clock = new ShowClock(show, {
    onTime: (time, part) => dog.strip.set({ time: clock(time), part }),
    onRow: row => {
      place.last = row;
      const news = place.duty.add([row]);
      raise(place, news);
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
  save();
}

export function setSound(on) {
  post.sound = on;
  if (on) bark();
  save();
}

export function setHide(on) {
  post.hide = on;
  dog.refresh();
  save();
}

/** «Пёс, забудь всё»: закрываем файл, глаза и окошко, стираем настройки. */
export function forget() {
  above?.close();
  Object.assign(post, DEFAULTS);
  try { localStorage.removeItem(STORE); } catch { /* браузер не даёт хранить, значит и стирать нечего */ }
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
  Object.assign(real, { alarms: new Alarms(), duty: null });
  post.trouble = '';
  stopShow();
  tell();
});

function saved() {
  try {
    const { limit, sound, hide } = JSON.parse(localStorage.getItem(STORE)) ?? {};
    return { limit: limit >= 40 && limit <= 95 ? limit : DEFAULTS.limit, sound: sound === true, hide: hide === true };
  } catch { return {}; }
}

function save() {
  try { localStorage.setItem(STORE, JSON.stringify({ limit: post.limit, sound: post.sound, hide: post.hide })); } catch { /* без хранилища настройки проживут до закрытия */ }
}
