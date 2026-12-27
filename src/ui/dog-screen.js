// Экран «Дежурство»: слева пёс и переводы, которые пришли при нём, справа его разрешения.
import { canStandAbove } from '../dog/above.js';
import { SPEED, pickShow } from '../dog/show.js';
import { day } from '../core/words.js';
import { app } from './state.js';
import { el, fill } from './dom.js';
import { dutyFeed } from './duty-feed.js';
import { dutyRights } from './duty-rights.js';
import { chooseFile } from './file-button.js';
import { icon } from './icons.js';
import { nightCard } from './night-card.js';
import { post } from './desk.js';
import { dog, stand } from './post.js';
import { startShow, stopShow } from './post-show.js';

let refresh = () => {};
/** Поменялась настройка или пёс что-то заметил: обновляем подписи, весь экран заново не рисуем. */
export const refreshDogScreen = () => refresh();

export function dogScreen() {
  const show = app.result && pickShow(app.result), place = kennel(show), rights = app.result && dutyRights(), news = app.result && dutyFeed();
  refresh = () => { place.refresh(); rights?.refresh(); news?.refresh(); };
  const screen = el('section.page.wide.duty', null,
    el('header.page-head', null, el('h1', null, 'Дежурство')),
    el('p.lead', null,
      'Пёс проверяет каждый новый перевод, как только он пришёл. Опасный увидит сразу и залает. Поставьте его поверх окон и работайте дальше.'),
    el('div.duty-halves', null,
      el('div', null, place.node, news?.node),
      el('div', null,
        rights
          ? rights.node
          : el('div.empty-duty', null, el('p', null, 'Псу пока нечего сторожить.'),
            el('button.main', { type: 'button', onclick: () => chooseFile('dog') }, 'Открыть файл CSV')),
        nightCard())));
  requestAnimationFrame(refresh);
  return screen;
}

/** Место, где пёс живёт. Он один: или здесь, или поверх окон. */
function kennel(show) {
  const above = canStandAbove();
  const home = el('div.kennel', { 'data-tour': 'kennel' });
  const hint = el('p.hint', { 'aria-live': 'polite' });
  const out = el('button.main', {
    type: 'button', 'data-tour': 'stand',
    onclick: () =>
      stand(!post.above).catch(problem => {
        console.warn(problem);
        hint.textContent = 'Окошко не открылось. Нажмите ещё раз.';
      }),
  });
  const demo = el('button', { type: 'button', onclick: () => (post.showing ? stopShow() : startShow()) });
  return {
    node: el('div', null, home, el('div.actions', null, above && out, show && demo), hint),
    refresh() {
      out.textContent = post.above ? 'Вернуть сюда' : 'Поставить поверх окон';
      fill(demo, icon(post.showing ? 'stop' : 'play'), post.showing ? 'Закончить показ' : 'Показать, как лает');
      hint.textContent = post.above ? 'Вкладку можно свернуть, но не закрывайте её: пёс уйдёт вместе с ней.'
        : post.showing ? `Это переводы за ${day(show.from)}, в ${SPEED} раз быстрее. Что будет дальше, пёс не знает.`
          : above ? '' : 'Поверх других программ пёс встаёт на компьютере, в Chrome и Edge.';
      home.classList.toggle('away', post.above);
      if (post.above) fill(home, el('p', null, 'Пёс сейчас поверх ваших окон.'));
      else if (dog.root.parentNode !== home) { fill(home); dog.mount(home); }
    },
  };
}
