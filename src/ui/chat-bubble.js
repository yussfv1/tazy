// Облачко: в окошке пса стоит то же, что он ответил в чате. Здесь же он просит разрешение послушать и рассказывает о тревоге вслух.
import { alarmText } from '../dog/talk.js';
import { openChat } from './chat.js';
import { LEAVES } from './chat-do.js';
import { askDog, hearDog, onTalk, pressTalk, talkAbout } from './chat-talk.js';
import { allowVoice, onVoice, permission, say, voice } from './chat-voice.js';
import { target } from './dog-answers.js';
import { desk, post } from './desk.js';
import { dog } from './post.js';

const READ = { least: 9000, letter: 75 }; // сколько ответ стоит в окошке: чем длиннее, тем дольше его читать, мс
const TALKS = new Set(['talk', 'listening', 'permit']);
let timer = 0, asked = false; // asked: спросили в самом окошке, поэтому ответ важнее тревоги

/** Счёт или перевод пёс показывает картинкой, остальное говорит облачком. */
function viewOf(answer) {
  const { topic, subject } = answer;
  return topic === 'about' && ['account', 'row'].includes(subject?.type)
    ? { kind: subject.type, id: subject.id }
    : { kind: 'talk', answer, talks: voice.speaking };
}

/** Пёс ответил. Тревогу на экране обычный ответ не закрывает: она ждёт решения. */
function showAnswer(answer) {
  const free = asked || dog.view.kind !== 'alarm';
  asked = false;
  if (!answer) return TALKS.has(dog.view.kind) && dog.home(); // разговор стёрли
  if (!free) return;
  const view = viewOf(answer);
  dog.show(view);
  rest(view, READ.least + answer.say.length * READ.letter);
}

/** Договорил, и через время возвращаемся к делу: сторожить. Часы берём у того окна, где стоит пёс: у свёрнутого сайта они засыпают. */
function rest(view, ms) {
  const clock = dog.root.ownerDocument.defaultView ?? window;
  clearTimeout(timer);
  timer = clock.setTimeout(() => {
    if (dog.view !== view) return;
    if (voice.speaking) rest(view, READ.least); else dog.home();
  }, ms);
}

function showVoice() {
  const { view } = dog, { listening, heard, speaking, trouble } = voice;
  if (listening) dog.show({ kind: 'listening', heard });
  else if (view.kind === 'listening') { if (trouble) dog.show({ kind: 'note', title: 'Не расслышал', text: trouble }); else dog.home(); }
  else if (view.kind === 'talk' && view.talks !== speaking) { view.talks = speaking; dog.refresh(); }
}

const PRESS = {
  answer: ({ answer: { buttons: [first] } }) => act(first),
  item: ({ answer: { items: [first] } }) => act({ ...first, what: 'open' }),
  chat: () => { window.focus(); openChat(); },
  allow: () => { allowVoice(); hearDog(); },
  refuse: () => dog.home(),
};
/** Кнопка в окошке поверх программ. Если ответ в приложении, открываем и его. */
function act(action) {
  if (LEAVES.has(action.what)) window.focus();
  pressTalk(action);
}

const BARKING = 700; // сначала гавкнет, потом расскажет, мс
const helper = {
  ask: text => { asked = true; askDog(text); },
  hear: () => {
    asked = true;
    if (post.mic || voice.listening) hearDog(); else dog.show({ kind: 'permit', ...permission() });
  },
  press: (id, view) => PRESS[id]?.(view),
  talks: () => voice.speaking,
  /** Залаял: теперь «почему?» и «что делать?» это про эту тревогу. Если голос разрешён, говорит, что случилось. */
  alarm: alarm => {
    talkAbout(() => target({ kind: 'alarm', alarm }));
    if (voice.listening) return;
    say(`Внимание. ${alarmText(alarm).map(part => part.strong ?? part.wide ?? part).join('')}`, { after: post.sound ? BARKING : 0 });
  },
};

/** Один раз при запуске: окошко, чат и голос узнают друг о друге. */
export function startBubble() {
  onTalk(showAnswer);
  onVoice(showVoice);
  desk.helper = helper;
}
