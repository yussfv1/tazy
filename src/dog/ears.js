// Уши пса: слушает один вопрос и сразу перестаёт. Постоянно не слушает никогда.
// Слова распознаёт сам браузер. Chrome и Edge отправляют запись вопроса на свой сервер, поэтому без согласия человека уши закрыты.
const LANG = 'ru-RU';
const QUIET = { before: 7000, after: 1400 }; // сколько ждём первого слова и сколько тишины значит «договорил», мс
const Listener = window.SpeechRecognition ?? window.webkitSpeechRecognition;
// Телефон сам понимает, где конец вопроса, а если попросить его не останавливаться, повторяет одни и те же слова
const phone = navigator.userAgentData?.mobile ?? /Android|iPhone|iPad/i.test(navigator.userAgent);
let local = false; // браузер умеет распознавать прямо на устройстве, тогда запись вообще никуда не уходит

export const canHear = () => Boolean(Listener);
export const hearsHere = () => local;

/** Узнаём заранее: в момент нажатия ждать уже нельзя, браузер забудет, что человек нажал кнопку. */
export async function prepareEars() {
  local = await Listener?.available?.({ langs: [LANG], processLocally: true }).then(state => state === 'available', () => false) ?? false;
}

const NOTHING = 'Ничего не услышал. Нажмите ещё раз и говорите сразу.';
const TROUBLE = {
  'not-allowed': 'Микрофон закрыт. Откройте его в адресной строке: значок слева от адреса.',
  'service-not-allowed': 'Браузер не разрешает распознавать голос. Напишите вопрос.',
  'audio-capture': 'Не нашёл микрофон. Проверьте, что он подключён.',
  'no-speech': NOTHING,
  'language-not-supported': 'Этот браузер не понимает русскую речь. Напишите вопрос.',
  network: 'Без интернета браузер не распознаёт голос. Напишите вопрос.',
};

/**
 * Слушаем один вопрос. onText(слова) зовём, пока человек говорит, onDone(вопрос, что пошло не так) один раз в конце.
 * Возвращает функцию «хватит слушать»: всё, что уже услышали, не пропадёт.
 */
export function listen({ onText, onDone }) {
  const ear = new Listener();
  let heard = '', trouble = '', over = false, timer = 0;
  const wait = ms => { clearTimeout(timer); timer = setTimeout(() => ear.stop(), ms); };
  const finish = () => {
    clearTimeout(timer);
    if (over) return;
    over = true;
    onDone(heard, heard ? '' : trouble || NOTHING);
  };
  Object.assign(ear, { lang: LANG, interimResults: true, maxAlternatives: 1, continuous: !phone });
  if (local) ear.processLocally = true;
  ear.onresult = ({ results }) => {
    heard = [...results].map(([best]) => best.transcript.trim()).join(' ').trim();
    onText(heard);
    if (heard && !phone) wait(QUIET.after);
  };
  ear.onerror = ({ error }) => { if (error !== 'aborted') trouble = TROUBLE[error] ?? 'Не расслышал. Попробуйте ещё раз.'; };
  ear.onend = finish;
  try { ear.start(); wait(QUIET.before); } catch { trouble = TROUBLE['service-not-allowed']; finish(); }
  return () => { ear.stop(); };
}
