// Что пёс делает по просьбе: открывает дело, бежит по следу, отмечает, встаёт поверх окон.
// Какую просьбу человек имел в виду, решает src/mind, а здесь только сами действия.
import { bark } from '../dog/voice.js';
import { openReport } from '../report/open.js';
import { go, open, redraw } from './app.js';
import { openCoinsExample, openExample } from './files.js';
import { chooseCoins } from './coins-box.js';
import { chooseFile } from './file-button.js';
import { setMark } from './marks.js';
import { post } from './desk.js';
import { allow, forget, setHide, setLimit, stand } from './post.js';
import { watch } from './post-watch.js';
import { saveTable } from './save-menu.js';

const LETTER = 1900; // длиннее ссылку на письмо Windows не откроет, а русская буква занимает в ней шесть знаков
let doors = { tour: () => {}, install: () => null };
/** Обучение и установка живут выше, в main.js: оттуда их и получаем. install() вернёт null, если ставить нечего. */
export const setDoors = given => { doors = given; };
export const canInstall = () => Boolean(doors.install());

/** Возвращает, что написать на кнопке: получилось или нет. */
export const copy = text => navigator.clipboard.writeText(text).then(() => 'Скопировано', () => 'Браузер не дал скопировать');

/** Открываем почту человека с готовым письмом. Не влезло в ссылку: текст уже скопирован, его остаётся вставить. */
async function mail({ subject, text }) {
  const copied = await copy(text), link = `mailto:?subject=${encodeURIComponent(subject)}`, whole = `${link}&body=${encodeURIComponent(text)}`;
  location.href = whole.length < LETTER ? whole : link;
  return copied === 'Скопировано' ? 'Текст скопирован, вставьте его в письмо' : copied;
}

function run({ type, id }) {
  open(type, id);
  if (!document.querySelector('.graph.running')) document.querySelector('[data-tour=run]')?.click();
}

/** Счёт с раскрытым черновиком: там номера операций можно нажимать. */
function explain({ id }) {
  open('account', id);
  const draft = document.querySelector('details.draft');
  draft.open = true;
  draft.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

const DO = {
  danger: () => go('danger'),
  go: ({ tab }) => go(tab),
  open: ({ type, id }) => open(type, id),
  explain,
  run,
  mark: ({ type, id, on = true }) => { setMark(type, id, on); redraw(); return on ? 'Отмечено' : 'Отметка снята'; },
  report: openReport,
  table: saveTable,
  copy: ({ text }) => copy(text),
  mail: ({ draft }) => mail(draft),
  file: () => chooseFile(),
  example: () => openExample(),
  coins: chooseCoins,
  coinsExample: openCoinsExample,
  watch: async ({ on }) => { await watch(on); return post.watching ? 'Сторожу' : null; },
  stand: async ({ on }) => { await stand(on); return post.above ? 'Стою поверх окон' : null; },
  speak: ({ on }) => allow({ speak: on }),
  hide: ({ on }) => setHide(on),
  limit: ({ value }) => setLimit(value),
  bark: () => bark(),
  trick: () => go('trick'),
  tour: () => doors.tour(),
  install: () => doors.install()?.(),
  forget,
};

/** Действия, после которых человек смотрит уже не на чат. На телефоне чат перед ними закрываем. */
export const LEAVES = new Set([
  'danger', 'go', 'open', 'explain', 'run', 'report', 'file', 'example', 'coins', 'coinsExample', 'trick', 'tour', 'forget',
]);

/** Возвращает, что написать на кнопке после нажатия, или пусто. */
export const act = ({ what, ...rest }) => DO[what](rest);
