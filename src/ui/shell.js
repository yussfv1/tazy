// Каркас приложения: слева разделы, внизу обучение и открытый файл. На телефоне разделы стоят строкой снизу.
import { number, transfers } from '../core/words.js';
import { head } from '../dog/drawing.js';
import { go } from './app.js';
import { forgetFile, mayReplace, openCoinsExample } from './files.js';
import { app } from './state.js';
import { canHear } from '../dog/ears.js';
import { chat, talkNow, toggleChat } from './chat.js';
import { voice } from './chat-voice.js';
import { chooseCoins } from './coins-box.js';
import { drawing, el, fill } from './dom.js';
import { chooseFile } from './file-button.js';
import { icon } from './icons.js';
import { menu } from './menu.js';
import { waitingAlarms } from './desk.js';
import { PARTS } from './titles.js';

/** onTour: человек хочет пройти обучение ещё раз. */
export function drawRail(rail, { onTour, install }) {
  const link = part => el('a',
    {
      href: `#${part.id}`,
      title: part.title, // в узком окне от раздела остаётся один значок
      class: [part.apart && 'apart', part.rare && 'rare'].filter(Boolean).join(' '),
      'data-tour': `part-${part.id}`,
      'aria-current': app.tab === part.id ? 'page' : null,
      onclick: event => { event.preventDefault(); go(part.id); },
    },
    icon(part.icon ?? part.id), el('span', null, part.title), counter(part));
  const parts = PARTS.filter(part => app.result || !part.count); // пока файла нет, показывать в этих разделах нечего
  fill(rail,
    el('a.brand', { href: '#cases', onclick: event => { event.preventDefault(); go('cases'); } }, logo(), 'Тазы'),
    askDog(),
    el('nav', { 'aria-label': 'Разделы' },
      !app.result
        && el('button.quiet',
          { type: 'button', title: 'Открыть файл', onclick: () => chooseFile() },
          icon('file'),
          el('span', null, 'Открыть файл')),
      parts.slice(0, 2).map(link),
      el('button.ask-phone',
        { type: 'button', 'data-tour': 'ask-phone', onclick: toggleChat },
        icon('chat'),
        el('span', null, 'Спросить')),
      parts.slice(2).map(link), menu([icon('more'), el('span', null, 'Ещё')], [
      ...PARTS.filter(part => part.rare).map(part => ({
        title: part.title, icon: part.icon ?? part.id, onclick: () => go(part.id),
      })),
      { title: 'Обучение', icon: 'play', onclick: onTour }, ...fileItems(),
    ], { style: 'button.quiet', up: true })),
    el('div.rail-foot', null,
      install && el('button.quiet', { type: 'button', title: 'Установить', onclick: install }, icon('save'), el('span', null, 'Установить')),
      el('button.quiet', { type: 'button', title: 'Обучение', onclick: onTour }, icon('play'), el('span', null, 'Обучение')),
      fileMenu()));
}

/** Главное место, куда нажать, если непонятно: спросить пса. Рядом микрофон, чтобы говорить сразу. */
const askDog = () => el('div.ask-dog', null,
  el('button', {
    type: 'button', 'data-tour': 'ask', title: 'Спросить Тазы', 'aria-pressed': String(chat.open), onclick: toggleChat,
  }, icon('chat'), el('span', null, 'Спросить')),
  canHear() && el('button.icon', {
    type: 'button', 'aria-label': voice.listening ? 'Я договорил' : 'Спросить голосом', title: 'Спросить голосом',
    'aria-pressed': String(voice.listening), onclick: talkNow,
  }, icon(voice.listening ? 'stop' : 'mic')));

export const logo = () => drawing(head(), '-4 -2 104 104', 'svg.logo');

function counter({ id, count }) {
  if (id === 'dog') {
    const alarms = waitingAlarms();
    return alarms > 0 && el('b.alarms', { title: 'Тревоги ждут решения' }, String(alarms));
  }
  return count && app.result && el('small', null, number(count(app.result)));
}

const fileItems = () => [
  { title: 'Открыть другой файл', icon: 'file', onclick: () => chooseFile() },
  app.result
    && {
      title: app.crypto ? 'Заменить файл с кошельками' : 'Добавить файл с кошельками',
      note: 'куда деньги ушли из банка',
      icon: 'wallet',
      onclick: chooseCoins,
    },
  app.result
    && !app.crypto
    && { title: 'Взять пример кошельков', note: 'учебный файл', icon: 'wallet', onclick: openCoinsExample },
  app.result
    && { title: 'Закрыть файл', icon: 'close', onclick: async () => { if (await mayReplace()) forgetFile(); } },
];

function fileMenu() {
  if (!app.result) return null;
  const { count } = app.result.summary;
  return menu(
    [icon('file'), el('span.file', null, el('b', null, app.file), el('small', null, transfers(count))), icon('down')],
    fileItems(),
    { style: 'button.quiet.file-button', up: true, label: `Файл ${app.file}` });
}
