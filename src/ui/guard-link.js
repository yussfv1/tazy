// Приложение открыл ночной сторож. Показываем его таблицу, а пёс на рабочем столе говорит то же, что пёс в чате.
import { guardBridge } from '../dog/bridge.js';
import { isNumber, splitSecrets } from '../dog/talk.js';
import { applyRows, open } from './app.js';
import { openHandle } from './files.js';
import { openChat, talkNow } from './chat.js';
import { hearDog, onTalk } from './chat-talk.js';
import { onVoice, voice } from './chat-voice.js';
import { post } from './desk.js';
import { watch } from './post-watch.js';
import { app, find } from './state.js';

const READ = { least: 7000, letter: 75 }; // сколько облачко стоит на столе: чем длиннее ответ, тем дольше его читать, мс

/** Суммы и номера спрятаны? Тогда и на рабочем столе вместо них точки. */
const safe = text => (post.hide
  ? splitSecrets(text, word => isNumber(word, app.result)).map(part => (part.secret ? '•••' : part.text)).join('')
  : text);

/** Возвращает true, если нас и правда открыл сторож. */
export async function joinGuard() {
  const bridge = guardBridge();
  if (!bridge) return false;
  post.night = true;
  const answers = {
    show: row => { applyRows(); if (app.result && find({ type: 'row', id: row })) open('row', row); },
    chat: () => openChat(),
    listen: () => {
      if (post.mic) return hearDog();
      bridge.say({ title: 'Сначала разрешите микрофон', text: 'Вопрос об этом уже в приложении.', front: true });
      talkNow();
    },
  };
  const obey = ({ do: what, row }) => answers[what]?.(row);

  await openHandle(bridge.handle, 'cases');
  if (!app.result) return true;
  await watch(true);
  onTalk(answer => answer && bridge.say({
    title: safe(answer.say), text: safe(answer.more[0] ?? ''), ms: READ.least + answer.say.length * READ.letter,
  }));
  let heard = false; // слушал ли пёс только что
  onVoice(() => {
    if (voice.listening) bridge.say({ title: 'Слушаю вас', text: voice.heard || 'Спросите, например: есть опасные переводы?', ms: 60_000 }, false);
    else if (heard && voice.trouble) bridge.say({ title: 'Не расслышал', text: voice.trouble });
    else if (heard && !voice.speaking) bridge.say({ calm: true });
    heard = voice.listening;
  });
  bridge.listen(obey);
  obey(bridge.want);
  return true;
}
