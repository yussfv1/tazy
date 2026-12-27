// Чат с псом: стоит справа от экрана, на телефоне занимает его целиком. Здесь только вид, сам разговор лежит в chat-talk.js.
import { canHear } from '../dog/ears.js';
import { canSpeak } from '../dog/speech.js';
import { isNumber, splitSecrets } from '../dog/talk.js';
import { app } from './state.js';
import { LEAVES } from './chat-do.js';
import { FIRST, askDog, clearTalk, hearDog, hello, onTalk, pressTalk, talk } from './chat-talk.js';
import { chatDog } from './chat-dog.js';
import { onVoice, quiet, tryVoice, voice } from './chat-voice.js';
import { el, fill, narrow } from './dom.js';
import { icon } from './icons.js';
import { post } from './desk.js';
import { allow } from './post.js';
import { purse } from './purse.js';
import { badge } from './score.js';

const WIDE = '(min-width: 1180px)'; // здесь чат стоит рядом с экраном и ничего не закрывает
const panel = document.getElementById('chat');
export const chat = { open: false };
const listeners = [];
/** Чат открыли или закрыли: каркас сдвигает колонки. */
export const onChat = callback => { listeners.push(callback); };

const dog = chatDog(), state = el('small'), trouble = el('p.chat-trouble', { role: 'alert' });
const log = el('div.chat-log', { role: 'log', 'aria-label': 'Разговор', tabindex: 0 }), hints = el('div.chat-hints');
const input = el('input', {
  type: 'text', placeholder: 'Спросите про счёт, день или банк', 'aria-label': 'Вопрос', autocomplete: 'off', enterkeyhint: 'send', maxlength: 300,
  oninput: () => drawTools(),
});
const send = el('button.icon.main', { type: 'submit', 'aria-label': 'Спросить' }, icon('send')),
  mic = el('button.icon', { type: 'button', onclick: hearDog });
const sound = el('button.icon.quiet', { type: 'button', onclick: () => {
  quiet();
  allow({ speak: !post.speak });
  if (post.speak) tryVoice(); // сразу слышно, каким голосом он будет отвечать
} });
let drawn = [], hidden = false; // какие реплики уже на экране и спрятаны ли в них числа

fill(panel,
  el('header.chat-head', null, dog.node, el('div', null, el('h2', null, 'Тазы'), state), sound,
    el('button.icon.quiet', { type: 'button', 'aria-label': 'Стереть разговор', title: 'Стереть разговор', onclick: clearTalk }, icon('erase')),
    el('button.icon.quiet', { type: 'button', 'aria-label': 'Закрыть чат', title: 'Закрыть', onclick: () => closeChat() }, icon('close'))),
  log, trouble,
  el(
    'form.chat-ask', { onsubmit: event => { event.preventDefault(); const text = input.value; input.value = ''; askDog(text); drawTools(); } }, input,
    send, mic
  ),
  el('p.hint.chat-note', null, icon('lock'), 'Отвечаю прямо здесь, без интернета'));
panel.addEventListener('keydown', event => { if (event.key === 'Escape') closeChat(); });

export function openChat() {
  if (!chat.open) setOpen(true);
  drawLog();
  drawTools();
  if (!narrow()) input.focus({ preventScroll: true }); // на телефоне сразу выскочила бы клавиатура и закрыла ответ
}
export function closeChat() {
  if (!chat.open) return;
  quiet();
  setOpen(false);
}
export const toggleChat = () => (chat.open ? closeChat() : openChat());
/** Микрофон рядом с кнопкой «Спросить»: одно нажатие, и можно говорить. */
export function talkNow() { openChat(); hearDog(); }

function setOpen(open) {
  chat.open = open;
  panel.hidden = !open;
  document.body.classList.toggle('chatting', open);
  for (const callback of listeners) callback();
}

/** Дописываем только новые реплики: тот, кому экран читают вслух, не услышит весь разговор заново. */
function drawLog() {
  if (hidden !== post.hide || drawn.some((message, i) => message !== talk.messages[i])) drawn = [];
  hidden = post.hide;
  panel.toggleAttribute('data-hide', hidden);
  if (!drawn.length) fill(log);
  if (!talk.messages.length) return fill(log, dogSays({ answer: hello(), count: FIRST }), hints);
  if (!drawn.length) fill(log);
  hints.remove();
  for (const message of talk.messages.slice(drawn.length))
    log.append(message.who === 'you' ? el('p.chat-you', null, words(message.text)) : dogSays(message));
  drawn = [...talk.messages];
  log.append(hints);
  const asked = [...log.querySelectorAll('.chat-you')].at(-1);
  log.scrollTo({ top: asked.offsetTop - 10, behavior: 'smooth' });
}

function dogSays(message) {
  const { answer } = message, { say, more, items, buttons, draft, chips } = answer;
  fill(hints, chips.map(text => el('button', { type: 'button', onclick: () => askDog(text) }, text)));
  return el('div.chat-dog', null,
    el('p', null, words(say)), more.map(text => el('p.chat-more', null, words(text))),
    draft && el('div.chat-letter', null, el('b', null, words(draft.subject)), words(draft.text)),
    items.length > 0 && cards(message), buttons.length > 0 && el('div.actions', null, buttons.map(answerButton)));
}

/** Карточки дел, счетов и переводов. Длинный список открывается по частям. */
function cards(message) {
  const { items } = message.answer, box = el('div.chat-cards');
  const showMore = () => { message.count += 10; draw(); };
  const draw = () => {
    const next = Math.min(10, items.length - message.count);
    fill(box, items.slice(0, message.count).map(card),
      next > 0 && el('button.quiet', { type: 'button', onclick: showMore }, `Показать ещё ${next} из ${items.length}`));
  };
  draw();
  return box;
}

const card = item => el('button.chat-card', { type: 'button', onclick: () => press({ ...item, what: 'open' }) },
  item.score === null ? purse() : badge(item.score), el('b', null, words(item.title)), el('small', null, words(item.note)));

function answerButton(action) {
  const node = el('button', { type: 'button', class: action.main ? 'main' : '', onclick: async () => {
    const word = await press(action);
    if (typeof word === 'string') node.textContent = word;
  } }, action.title);
  return node;
}

/** Ответ откроется на экране, а на узком экране его закрыл бы чат. */
function press(action) {
  leaveFor(action);
  return pressTalk(action);
}
function leaveFor({ what }) {
  if (LEAVES.has(what) && !matchMedia(WIDE).matches) closeChat();
}

const words = text => splitSecrets(text, word => isNumber(word, app.result))
  .map(({ text: part, secret }) => (secret ? el('span.secret', { tabindex: post.hide ? 0 : null }, part) : part));

function drawTools() {
  const typed = Boolean(input.value.trim()), { listening, speaking, heard } = voice;
  send.hidden = !typed && canHear();
  mic.hidden = typed || !canHear();
  label(mic, listening ? 'stop' : 'mic', listening ? 'Я договорил' : 'Спросить голосом', listening);
  label(sound, post.speak ? 'loud' : 'mute', post.speak ? 'Не отвечать вслух' : 'Отвечать вслух', post.speak);
  sound.hidden = !canSpeak();
  input.placeholder = listening ? heard || 'Говорите…' : 'Спросите про счёт, день или банк';
  state.textContent = listening
    ? 'слушаю вас'
    : speaking
    ? 'говорю'
    : post.looking
    ? 'вижу файл и одно окно'
    : post.watching
    ? 'слежу за файлом'
    : app.file
    ? 'вижу только ваш файл'
    : 'жду файл';
  trouble.textContent = voice.trouble;
  trouble.hidden = !voice.trouble;
  panel.classList.toggle('listening', listening);
  dog.set(listening ? 'listens' : speaking ? 'talks' : 'waits');
}
function label(button, name, title, pressed) {
  button.title = title;
  button.setAttribute('aria-label', title);
  button.setAttribute('aria-pressed', String(pressed));
  fill(button, icon(name));
}

/** Что-то поменялось снаружи: файл, настройки или голос. */
export function refreshChat() {
  if (!chat.open) return;
  drawTools();
  if (hidden !== post.hide || !talk.messages.length) drawLog();
}
onVoice(refreshChat);
onTalk(answer => {
  if (!chat.open) return;
  drawLog();
  drawTools();
  if (answer?.now && LEAVES.has(answer.now.what) && !matchMedia(WIDE).matches) setTimeout(closeChat, 900); // пёс уже открыл то, что просили
});
