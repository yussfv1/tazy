// Разговор с псом: помнит, что спросили и о чём шла речь, спрашивает «мозг» (src/mind) и сразу делает то, о
// чём попросили.
// Один и тот же разговор видно в чате и в окошке пса: помощник у человека один.
import { canStandAbove } from '../dog/above.js';
import { canHear } from '../dog/ears.js';
import { canSpeak } from '../dog/speech.js';
import { canWatch } from '../dog/watch-file.js';
import { reply } from '../mind/reply.js';
import { MINUTE } from '../core/words.js';
import { applyRows, redraw } from './app.js';
import { onOpen } from './files.js';
import { act, canInstall } from './chat-do.js';
import { hear, quiet, say } from './chat-voice.js';
import { byKey, fromKey, withKey } from './moved.js';
import { post, waitingAlarms } from './desk.js';
import { data } from './post.js';
import { app, find } from './state.js';

export const FIRST = 3;      // сколько карточек показываем сразу, остальные по кнопке
const LONG = 300, KEEP = 80; // длиннее вопросы обрезаем, старые реплики забываем
const TALKED = new Set(['case', 'group', 'account', 'row']); // о чём пёс умеет рассказывать

export const talk = { messages: [] }; // { who: 'you', text } или { who: 'dog', answer, count: сколько карточек видно }
const listeners = [];
/** Зовём, когда в разговоре появилось новое: callback(ответ). null: разговор стёрли. */
export const onTalk = callback => { listeners.push(callback); };
const tell = answer => { for (const callback of listeners) callback(answer); };

let subject = () => null, screen = '';
/** О чём идёт речь. Функция, а не номер: пока человек думает, в файл могут дописать строки. */
export const talkAbout = where => { subject = where; };

// Номера дел сдвигаются вместе с файлом. Поэтому рядом с номером храним то, что не меняется, а перед делом
// ищем номер заново
const keep = target => {
  const item = TALKED.has(target?.type) && app.result && find(target);
  return item ? { ...target, ...withKey({ type: target.type, id: target.id }, item) } : target;
};
const fresh = target => (target?.type && app.result ? { ...target, ...byKey(target, app.result) } : target);

/** Что сейчас открыто на экране. По нему понятно, кто такой «он» в вопросе «почему он опасный?». */
function onScreen() {
  const target = ['cases', 'accounts'].includes(app.tab) ? app.selected ?? app.focus : null;
  return target && TALKED.has(target.type) ? target : null;
}

/** Предмет разговора. Человек открыл другое дело, значит спрашивает о нём. Иначе это то, о чём говорили только что. */
function subjectNow() {
  const now = onScreen(), key = JSON.stringify(now), moved = key !== screen;
  screen = key;
  return (moved && now) || subject() || now;
}

function world() {
  const now = new Date(), shown = talk.messages.findLast(({ answer }) => answer?.items.length), said = talk.messages.filter(({ answer }) => answer);
  return {
    result: app.result, crypto: app.crypto, file: app.file, example: app.example, subject: subjectNow(),
    // в файле время без часового пояса, поэтому и часы берём так же
    now: now.getTime() - now.getTimezoneOffset() * MINUTE,
    marked: [...app.marked].map(fromKey).filter(({ type }) => TALKED.has(type)),
    coins: [...app.marked].filter(key => key.startsWith('wallet:')).length, // отмеченные кошельки: в отчёте они есть
    shown: shown && { items: shown.answer.items, count: shown.count },
    last: said.at(-1)?.answer ?? null, turn: said.length, // на что человек говорит «да» и сколько раз пёс уже отвечал
    limit: post.limit, hide: post.hide, speaking: post.speak, watching: post.watching, looking: post.looking,
    above: post.above,
    eyes: data.eyes, waiting: waitingAlarms(),
    can: { above: canStandAbove(), watch: canWatch(), hear: canHear(), speak: canSpeak(), install: canInstall() },
  };
}

/** С чего начинается разговор, пока человек ничего не спросил. */
export const hello = () => reply('Привет', world());

/** Человек спросил. aloud: спросил голосом, значит после ответа вслух слушаем следующий вопрос. */
export function askDog(text, { aloud = false } = {}) {
  const question = text.trim().slice(0, LONG), before = app.result;
  if (!question) return;
  quiet();
  applyRows(); // пока человек читал, в файл могли дописать переводы: отвечаем уже по новым
  if (app.result !== before) redraw();
  const found = reply(question, world());
  const answer = { ...found, items: found.items.map(keep), buttons: found.buttons.map(keep) };
  if (answer.subject) { const kept = keep(answer.subject); talkAbout(() => fresh(kept)); }
  talk.messages.push({ who: 'you', text: question }, { who: 'dog', answer, count: FIRST });
  talk.messages.splice(0, talk.messages.length - KEEP);
  if (answer.now) act(answer.now);
  screen = JSON.stringify(onScreen()); // это дело открыл пёс, а не человек
  tell(answer);
  say(answer.say, { next: aloud ? askAloud : null });
}
const askAloud = question => askDog(question, { aloud: true });
export const hearDog = () => hear(askAloud);

/** Кнопка под ответом. Возвращает, что написать на ней после нажатия, или null. */
export function pressTalk(action) {
  if (action.what === 'say') askDog(action.text);
  else if (action.what === 'clear') clearTalk();
  else if (action.what === 'hear') hearDog();
  else {
    const now = fresh(action);
    return !TALKED.has(now.type) || find(now) ? act(now) : 'Этого в файле больше нет';
  }
  return null;
}

export function clearTalk() {
  quiet();
  talk.messages = [];
  talkAbout(() => null);
  screen = '';
  tell(null);
}

onOpen(clearTalk); // номера в прежних ответах были из другого файла
