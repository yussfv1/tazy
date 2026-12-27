// Что происходит на посту прямо сейчас: тревоги, слежка, показ. Общее для файлов post, post-watch и post-show.
import { Alarms } from '../dog/alarms.js';
import { bark } from '../dog/voice.js';
import { savedSettings } from './dog-settings.js';

export const post = { ...savedSettings(), watching: false, looking: null, above: false, showing: false, trouble: '' };

export const desk = {
  real: { alarms: new Alarms(), duty: null, chosen: false }, // chosen: человек сам включал или выключал слежку
  demo: null, // показ идёт отдельно, чтобы его тревоги не смешались с настоящими
  above: null, // окошко поверх других окон
  // само окошко с псом и то, что в нём, когда человек ничего не спросил. Их создаёт post.js
  dog: null,
  home: null,
};

let listener = () => {};
/** Зовём, когда у пса что-то поменялось: экран «Дежурство» и меню обновят подписи. */
export const onPost = callback => { listener = callback; };
export const changed = () => listener();

export const nowAt = () => desk.demo ?? desk.real;
/** Чьими часами пользоваться: у свёрнутого сайта они засыпают, у окошка нет. */
export const here = () => desk.above ?? window;
export const waitingAlarms = () => desk.real.alarms.list.length;

/** Пёс учуял странное. */
export function raise(place, news) {
  if (!news.length) return;
  place.alarms.add(news);
  if (place === nowAt()) desk.dog.home();
  if (post.sound) bark();
  tell();
}

export function tell() {
  // у установленного приложения на значке появится число тревог
  navigator.setAppBadge?.(waitingAlarms()).catch(() => {});
  changed();
}
