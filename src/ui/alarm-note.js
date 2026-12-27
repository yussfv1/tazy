// Тревога поверх любого экрана приложения. Нужна, когда человек работает, а окошка с псом рядом нет.
import { head } from '../dog/drawing.js';
import { alarmText } from '../dog/talk.js';
import { go } from './app.js';
import { drawing, el } from './dom.js';
import { icon } from './icons.js';
import { freshAlarm, post } from './desk.js';
import { pressDog } from './post.js';
import { badge } from './score.js';
import { app } from './state.js';

let last = null, box = null; // last: о какой тревоге уже сказали. Закрытая карточка сама не вернётся, а тревога ждёт на «Дежурстве»
const close = () => { box?.remove(); box = null; };

/** Зовём, когда у пса что-то поменялось. */
export function refreshAlarm() {
  const alarm = freshAlarm(), seen = post.above || app.tab === 'dog'; // тревогу и так видно в окошке пса
  if (alarm === last && !seen) return;
  last = alarm;
  close();
  if (!alarm || seen) return;
  box = el('aside.alarm-note', { role: 'alert' }, drawing(head(), '-4 -2 104 104', 'svg.logo'),
    el('div', null,
      el(
        'p', null, badge(alarm.item.score), alarmText(alarm).map(part => (typeof part === 'string' ? part : part.wide ?? el('b', null, part.strong)))
      ),
      el('div.actions', null, button('Показать путь', () => pressDog('path', { kind: 'alarm', alarm }), 'main'), button('К псу', () => go('dog')))),
    el('button.icon.quiet', { type: 'button', 'aria-label': 'Закрыть', onclick: close }, icon('close')));
  document.body.append(box);
}

const button = (title, onclick, style = '') => el('button', { type: 'button', class: style, onclick: () => { close(); onclick(); } }, title);
