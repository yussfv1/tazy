// Правая половина «Дежурства»: что псу можно и как ему себя вести. Каждое разрешение даёт человек и в любой момент забирает.
import { SUSPICIOUS } from '../core/score.js';
import { plural } from '../core/words.js';
import { canHear } from '../dog/ears.js';
import { askNotify, canNotify } from '../dog/notify.js';
import { canSpeak, hasOwn, onVoices, voices } from '../dog/speech.js';
import { canWatch } from '../dog/watch-file.js';
import { canLook } from '../eyes/look.js';
import { permission, quiet, tryVoice } from './chat-voice.js';
import { el, fill } from './dom.js';
import { post } from './desk.js';
import { icon } from './icons.js';
import { allow, forget, setHide, setLimit, setSound } from './post.js';
import { look, watch } from './post-watch.js';
import { app } from './state.js';

const FROM = SUSPICIOUS, TO = 95;
let voicesCame = () => {};
onVoices(() => voicesCame());

export function dutyRights() {
  const trouble = el('p.trouble', { role: 'alert' });
  const follow = toggle('Замечать новые переводы', on => watch(on)), hear = toggle('Слушать вопросы', on => allow({ mic: on })), talk = voiceRow();
  const tell = toggle('Присылать уведомления', async on => {
    const yes = on && await askNotify();
    post.trouble = on && !yes ? 'Браузер не разрешил уведомления. Включить их можно в адресной строке: значок слева от адреса.' : '';
    allow({ notify: yes });
  });
  const share = el('button', { type: 'button', onclick: () => look(!post.looking) });
  const sound = toggle('Лаять вслух', setSound), hide = toggle('Прятать суммы и номера', setHide);

  return {
    node: el('div.rights', null, trouble,
      el('section', { 'data-tour': 'rights' }, el('h2', null, 'Что псу можно'), el('p.hint', null, 'Пока вы не разрешили, пёс '
        + 'этого не делает.'), el('ul.settings', null,
        row(
          'Замечать новые переводы', canWatch() ? 'Когда в открытый файл допишут строки' : 'Умеет в Chrome и Edge на компьютере',
          canWatch() && follow.node
        ),
        row(
          'Видеть одно окно', canLook() ? 'Узнаёт в нём только номера из файла, картинку не хранит' : 'Умеет только на компьютере', canLook() && share
        ),
        row('Слушать вопросы', canHear() ? permission().text : 'Этот браузер не умеет слушать', canHear() && hear.node),
        talk.node,
        row('Присылать уведомления', canNotify() ? 'Если приложение свёрнуто. Без сумм и номеров' : 'Этот браузер не умеет',
          canNotify() && tell.node))),
      el('section', null, el('h2', null, 'Как себя вести'), el('ul.settings', null,
        loudness(),
        row('Лаять вслух', null, sound.node),
        row('Прятать суммы и номера', 'Если за спиной стоят люди. Наведите мышь, и число откроется', hide.node),
        forgetRow()))),
    refresh() {
      trouble.textContent = post.trouble;
      trouble.hidden = !post.trouble;
      follow.set(post.watching);
      hear.set(post.mic);
      talk.refresh();
      tell.set(post.notify);
      sound.set(post.sound);
      hide.set(post.hide);
      share.textContent = post.looking ? 'Больше не показывать' : 'Выбрать окно';
    },
  };
}

/** Отвечать вслух. Обычно пёс говорит своим голосом, но можно выбрать и русский голос устройства. */
function voiceRow() {
  const box = el('span.actions'), note = el('small');
  const switcher = toggle('Отвечать вслух', on => {
    allow({ speak: on });
    if (on) tryVoice(); else quiet();
  });
  const pick = el('select', { 'aria-label': 'Голос пса', onchange: () => { allow({ speaker: pick.value }); tryVoice(); } });
  const refresh = () => {
    const theirs = voices().map(({ name }) => ({ name, title: name.replace(/^Microsoft /, '').split(' ')[0] }));
    const list = [...(hasOwn() ? [{ name: '', title: 'Голос Тазы' }] : []), ...theirs];
    const where = hasOwn() && !theirs.some(({ name }) => name === post.speaker) ? 'в самом приложении' : 'на самом устройстве';
    note.textContent = canSpeak() ? `Голос лежит ${where}, ответы в интернет не уходят` : 'Этот браузер не умеет говорить вслух';
    fill(pick, list.map(({ name, title }) => el('option', { value: name, selected: name === post.speaker }, title)));
    fill(box, post.speak && list.length > 1 && el('span.pick-one', null, pick, icon('down')), canSpeak() && switcher.node);
    switcher.set(post.speak);
  };
  voicesCame = refresh;
  return { node: row('Отвечать вслух', note, box), refresh };
}

/** С какой оценки лаять. Рядом сразу видно, на сколько дел этого файла он залает. */
function loudness() {
  const { cases } = app.result, value = el('output'), heard = el('small');
  const show = limit => {
    const count = cases.filter(item => item.score >= limit).length, loud = plural(count, 'дело', 'дела', 'дел');
    value.textContent = String(limit);
    heard.textContent = `В этом файле залает на ${cases.length > 1 && count === cases.length ? `все ${loud}` : `${loud} из ${cases.length}`}`;
  };
  const limit = el('input', {
    type: 'range', min: FROM, max: TO, value: post.limit, 'aria-label': 'С какой оценки лаять',
    oninput: () => { show(Number(limit.value)); setLimit(Number(limit.value)); },
  });
  show(post.limit);
  return row('Лаять, если риск от', heard, el('span.limit', null, limit, value));
}

const row = (title, note, control) => el(
  'li', null, el('div', null, el('b', null, title), note && (note.nodeType ? note : el('small', null, note))), control
);

function toggle(label, onChange) {
  const box = el('input.switch', { type: 'checkbox', role: 'switch', 'aria-label': label, onchange: () => onChange(box.checked) });
  return { node: box, set: value => { box.checked = value; } };
}

/** Забыть всё просим подтвердить: отметки человека после этого не вернуть. */
function forgetRow() {
  const box = el('span.actions'), ask = () => fill(box, el('button', { type: 'button', onclick: sure }, 'Забыть'));
  const sure = () => { fill(
    box, el('button.main', { type: 'button', onclick: forget }, 'Да, забыть'), el('button', { type: 'button', onclick: ask }, 'Нет')
  ); box.firstChild.focus(); };
  ask();
  return row('Забыть всё', 'Закроет файл и сотрёт отметки, разговор и настройки. Сам файл останется у вас', box);
}
