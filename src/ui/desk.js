// Что происходит на посту прямо сейчас: тревоги, лента, слежка, показ. Общее для файлов post, post-watch и post-show.
import { Alarms } from '../dog/alarms.js';
import { notify } from '../dog/notify.js';
import { bark } from '../dog/voice.js';
import { go } from './app.js';
import { savedSettings } from './dog-settings.js';

const FEED = 40; // сколько последних переводов помнит лента

export const post = {
  ...savedSettings(), watching: false, looking: null, above: false, showing: false, trouble: '',
  night: false, // приложение открыл ночной сторож
};

/** Чистый пост. chosen: человек сам включал или выключал слежку. feed: что пришло при псе, свежее сверху. */
export const emptyPost = () => ({ alarms: new Alarms(), duty: null, feed: [], fresh: null, chosen: false });

export const desk = {
  real: emptyPost(),
  demo: null, // показ идёт отдельно, чтобы его тревоги не смешались с настоящими
  above: null, // окошко поверх других окон
  // само окошко с псом и то, что в нём, когда человек ничего не спросил. Их создаёт post.js
  dog: null,
  home: null,
  // Разговор и голос живут в chat-bubble.js. Он сам приходит сюда, иначе файлы импортировали бы друг друга по кругу.
  helper: { ask: () => {}, hear: () => {}, press: () => {}, alarm: () => {}, talks: () => false },
};

let listener = () => {};
/** Зовём, когда у пса что-то поменялось: экран «Дежурство» и меню обновят подписи. */
export const onPost = callback => { listener = callback; };
export const changed = () => listener();

export const nowAt = () => desk.demo ?? desk.real;
/** Чьими часами пользоваться: у свёрнутого сайта они засыпают, у окошка нет. */
export const here = () => desk.above ?? window;
export const waitingAlarms = () => desk.real.alarms.list.length;
/** Последняя тревога, если человек её ещё не решил. */
export const freshAlarm = () => (desk.real.alarms.list.includes(desk.real.fresh) ? desk.real.fresh : null);
/** Переводы, которые пришли при псе, свежие сверху: { row, score, bark } */
export const feed = () => nowAt().feed;

/** Пёс учуял странное. */
export function raise(place, news) {
  const before = place.alarms.current?.item;
  place.alarms.refresh(alarm => place.duty.again(alarm));
  if (!news.length) {
    if (place === nowAt() && desk.dog.view.kind === 'alarm' && place.alarms.current?.item !== before) desk.dog.home();
    return;
  }
  place.alarms.add(news);
  // по одному следу могло прийти сразу несколько тревог, осталась одна
  place.fresh = news.find(alarm => place.alarms.list.includes(alarm));
  if (place === nowAt()) desk.dog.home();
  if (post.sound) bark();
  desk.helper.alarm(place.fresh);
  if (post.notify && place === desk.real && document.hidden && !desk.above) {
    const { score } = place.fresh.item;
    notify('Опасный перевод', `Риск ${score} из 100. Нажмите, и пёс покажет путь денег.`, () => go('dog'));
  }
  tell();
}

/** Запоминаем для ленты, что пёс увидел и что об этом решил. Бывает, что странным стал и перевод постарше. */
export function remember(place, rows, news) {
  const barked = new Set(news.map(({ row }) => row.id)), score = id => place.duty.scoreOf(id);
  const seen = rows.map(row => ({ row, score: score(row.id), bark: barked.has(row.id) })).reverse();
  // новые переводы могли и поднять прежнюю оценку, и всё объяснить: в ленте стоит то, что пёс думает теперь
  const old = place.feed.map(item => ({ ...item, score: score(item.row.id) ?? item.score, bark: item.bark || barked.has(item.row.id) }));
  place.feed = [...seen, ...old].slice(0, FEED);
}

export function tell() {
  // у установленного приложения на значке появится число тревог
  navigator.setAppBadge?.(waitingAlarms()).catch(() => {});
  changed();
}
