// Экран «Дежурство»: пёс сидит в маленьком окне поверх других программ. Слева само окно, справа настройки.
import { canStandAbove } from '../dog/above.js';
import { SPEED, pickShow } from '../dog/show.js';
import { canWatch } from '../dog/watch-file.js';
import { canLook } from '../eyes/look.js';
import { day, plural } from '../core/words.js';
import { app } from './state.js';
import { el, fill } from './dom.js';
import { chooseFile } from './file-button.js';
import { icon } from './icons.js';
import { post } from './desk.js';
import { dog, forget, setHide, setLimit, setSound, stand } from './post.js';
import { startShow, stopShow } from './post-show.js';
import { look, watch } from './post-watch.js';

const FROM = 40, TO = 95;
let refresh = () => {};
/** Поменялась настройка или пёс что-то заметил: обновляем подписи, весь экран заново не рисуем. */
export const refreshDogScreen = () => refresh();

export function dogScreen() {
  const show = app.result && pickShow(app.result), place = kennel(show), rights = settings();
  refresh = () => { place.refresh(); rights?.refresh(); };
  const screen = el('section.page.wide.duty', null,
    el('header.page-head', null, el('h1', null, 'Дежурство')),
    el('p.lead', null,
      'Пёс сидит в маленьком окне, пока вы работаете в других программах. Вставьте номер счёта, и он скажет, опасен ли счёт. Придёт опасный перевод, и он залает.'),
    el('div.duty-halves', null, place.node,
      rights
        ? rights.node
        : el('div.empty-duty', null, el('p', null, 'Псу пока нечего сторожить.'),
          el('button.main', { type: 'button', onclick: () => chooseFile('dog') }, 'Открыть файл CSV'))));
  requestAnimationFrame(refresh);
  return screen;
}

/** Место, где пёс живёт. Он один: или здесь, или поверх окон. */
function kennel(show) {
  const above = canStandAbove();
  const home = el('div.kennel', { 'data-tour': 'kennel' });
  const hint = el('p.hint', { 'aria-live': 'polite' });
  const out = el('button.main', {
    type: 'button',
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

function settings() {
  if (!app.result) return null;
  const { cases } = app.result, trouble = el('p.trouble', { role: 'alert' });
  const follow = toggle('Замечать новые строки в файле', on => watch(on));
  const sound = toggle('Лаять вслух', setSound);
  const hide = toggle('Прятать суммы и номера', setHide);
  const share = el('button', { type: 'button', onclick: () => look(!post.looking) });
  const value = el('output'), heard = el('small');
  const loud = limit => {
    const count = cases.filter(item => item.score >= limit).length;
    value.textContent = String(limit);
    const all = cases.length > 1 && count === cases.length, loudOn = plural(count, 'дело', 'дела', 'дел');
    heard.textContent = `В этом файле залает на ${all ? `все ${loudOn}` : `${loudOn} из ${cases.length}`}`;
  };
  const limit = el('input', {
    type: 'range',
    min: FROM,
    max: TO,
    value: post.limit,
    'aria-label': 'С какой оценки лаять',
    oninput: () => { loud(Number(limit.value)); setLimit(Number(limit.value)); },
  });
  loud(post.limit);

  return {
    node: el('ul.settings', null, trouble,
      row('Лаять, если риск от', heard, el('span.limit', null, limit, value)),
      row('Новые строки в файле',
        canWatch() ? 'Заметит, когда в файл допишут переводы' : 'Умеет в Chrome и Edge на компьютере',
        canWatch() && follow.node),
      row('Счета в другом окне',
        canLook() ? 'Узнаёт только номера из файла, картинку не хранит' : 'Умеет только на компьютере',
        canLook() && share),
      row('Лаять вслух', null, sound.node),
      row('Прятать суммы и номера', 'Если за спиной стоят люди. Наведите мышь, и число откроется', hide.node),
      forgetRow()),
    refresh() {
      trouble.textContent = post.trouble;
      trouble.hidden = !post.trouble;
      follow.set(post.watching);
      sound.set(post.sound);
      hide.set(post.hide);
      share.textContent = post.looking ? 'Больше не показывать' : 'Выбрать окно';
    },
  };
}

const row = (title, note, control) => el('li', null,
  el('div', null, el('b', null, title), note && (note.nodeType ? note : el('small', null, note))),
  control);

function toggle(label, onChange) {
  const box = el('input.switch', {
    type: 'checkbox', role: 'switch', 'aria-label': label, onchange: () => onChange(box.checked),
  });
  return { node: box, set: value => { box.checked = value; } };
}

/** Забыть всё просим подтвердить: отметки человека после этого не вернуть. */
function forgetRow() {
  const box = el('span.actions'), ask = () => fill(box, el('button', { type: 'button', onclick: sure }, 'Забыть'));
  const sure = () => {
    fill(box,
      el('button.main', { type: 'button', onclick: forget }, 'Да, забыть'),
      el('button', { type: 'button', onclick: ask }, 'Нет'));
    box.firstChild.focus();
  };
  ask();
  return row('Забыть всё', 'Закроет файл и сотрёт отметки и настройки. Сам файл останется у вас', box);
}
