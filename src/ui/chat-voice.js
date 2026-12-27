// Разговор голосом. Слушаем только после нажатия на микрофон. Ответив вслух, пёс ждёт ещё один вопрос, а если
// тихо, сам перестаёт.
import { canHear, hearsHere, listen } from '../dog/ears.js';
import { aloud, canSpeak, hush, speak } from '../dog/speech.js';
import { ask } from './ask.js';
import { post } from './desk.js';
import { allow } from './post.js';

export const voice = { listening: false, speaking: false, heard: '', trouble: '' };

const listeners = [];
let stop = null, turn = 0; // turn растёт с каждой репликой: старые «я договорил» больше ничего не значат
/** Зовём, когда пёс начал или перестал слушать и говорить. */
export const onVoice = callback => { listeners.push(callback); };
const set = next => { Object.assign(voice, next); for (const callback of listeners) callback(); };

/** Что человек разрешает. Пишем прямо, куда уходит запись: файл и ответы остаются здесь в любом случае. */
export const permission = () => ({
  title: 'Можно вас послушать?',
  text: 'Слушаю, когда вы нажали на микрофон, и ещё немного после своего ответа: вдруг вы спросите дальше. '
    + (hearsHere() ? 'Слова распознаются прямо здесь, запись никуда не уходит.'
      : 'Речь распознаёт браузер, запись голоса может уйти на его сервер. Ваш файл никуда не уходит.'),
});

const permitted = async () => {
  const { title, text } = permission();
  return await ask(title, text, [
    { id: '', title: 'Не надо' }, { id: 'yes', title: 'Разрешить', main: true },
  ]) === 'yes';
};

/** Человек разрешил микрофон. Отвечаем тоже вслух: выключить голос можно рядом. */
export const allowVoice = () => allow({ mic: true, micHere: hearsHere(), speak: canSpeak() });

/** Нажали микрофон. Второе нажатие значит «я договорил». onQuestion(слова) зовём, когда услышали вопрос. */
export async function hear(onQuestion) {
  if (voice.listening) return stop();
  if (!canHear()) return set({ trouble: 'Этот браузер не умеет слушать. Напишите вопрос.' });
  quiet();
  // разрешили, пока слова распознавались на компьютере, а теперь их распознаёт сервер: спрашиваем заново
  if (!post.mic || (post.micHere && !hearsHere())) {
    if (!(await permitted())) return;
    allowVoice();
  }
  start(onQuestion);
}

/** again: пёс уже ответил и ждёт, не спросят ли ещё. Если тихо, это не ошибка. */
function start(onQuestion, again = false) {
  const mine = ++turn;
  set({ listening: true, heard: '', trouble: '' });
  stop = listen({
    onText: heard => { if (mine === turn) set({ heard }); },
    onDone: (question, trouble) => {
      if (mine !== turn) return;
      set({ listening: false, heard: '', trouble: again ? '' : trouble });
      if (question && post.mic) onQuestion(question);
    },
  });
}

/** Сказать вслух, если человек это разрешил. next: чей вопрос слушать после ответа. */
export function say(text, { next = null } = {}) {
  if (!post.speak || !canSpeak()) return;
  const mine = ++turn;
  speak(aloud(text, { hide: post.hide }), { name: post.voice, onEnd: () => {
    if (mine !== turn) return;
    set({ speaking: false });
    if (next && post.mic) start(next, true);
  } });
  set({ speaking: true, listening: false });
}

/** Разрешение забрали посреди вопроса: выключаем микрофон сразу, а то, что успели услышать, выбрасываем. */
export const heed = () => { if (voice.listening && !post.mic) quiet(); };

/** Замолчать и больше не слушать. */
export function quiet() {
  turn++;
  if (voice.listening) stop();
  hush();
  if (voice.listening || voice.speaking) set({ listening: false, speaking: false, heard: '' });
}
