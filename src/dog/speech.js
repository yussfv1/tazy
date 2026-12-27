// Голос пса: читает ответ вслух. Берём только голоса, которые лежат на самом устройстве.
// Онлайн-голоса звучат живее, но для них браузер отправляет текст ответа на сервер, а в нём суммы и номера.
const FAST = 1.06;

export const voices = () => (window.speechSynthesis?.getVoices() ?? []).filter(({ lang, localService }) => localService && /^ru/i.test(lang));
export const canSpeak = () => voices().length > 0;
/** Список голосов браузер загружает не сразу. */
export const onVoices = callback => window.speechSynthesis?.addEventListener('voiceschanged', callback);

const WORDS = [
  [/PDF/g, 'пэ дэ эф'], [/CSV/g, 'си эс ви'], [/IBAN/g, 'айбан'], [/KZ/g, 'ка зет'], [/Kaspi/g, 'Каспи'], [/eGov(\.kz| Mobile)?/g, 'е гов'],
  [/Enigma/g, 'Энигма'], [/Chrome/g, 'Хром'], [/Edge/g, 'Эдж'],
];

const SECRET = /₸|[A-Z]{1,4}\d/;

/**
 * Текст с экрана → текст для голоса: «ACC0162» читаем как «счёт 162», а «900 000 ₸» как «девятьсот тысяч тенге».
 * hide: фразы с суммами и номерами вслух не говорим.
 */
export function aloud(text, { hide = false } = {}) {
  let words = text.replace(/[\u00A0\u202F]/g, ' ');
  if (hide && SECRET.test(words)) words = [
    ...words.split(/(?<=[.!?])\s+/).filter(part => !SECRET.test(part)), 'Суммы и номера показал на экране.',
  ].join(' ');
  words = words.replace(/(\d) (?=\d{3}(?!\d))/g, '$1').replace(/₸/g, 'тенге').replace(/→/g, 'на')
    .replace(/(сч[её]т[а-я]*|владельц[а-я]+) [A-Z]{2,}[\dA-Z]*?0*(\d{1,4})(?![\dA-Z])/gi, '$1 $2')
    .replace(/(?<![A-Z\d])[A-Z]{2,4}[\dA-Z]*?0*(\d{1,4})(?![\dA-Z])/g, 'счёт $1').replace(/(?<![A-Z\d])T0*(\d+)/g, '$1');
  for (const [from, to] of WORDS) words = words.replace(from, to);
  return words.replace(/[«»]/g, '').replace(/ – /g, ', ').replace(/\s+/g, ' ').trim();
}

/** Сказать вслух. Прежнюю фразу обрываем: свежий ответ важнее. name: какой голос выбрал человек. */
export function speak(text, { name = '', onEnd = () => {} } = {}) {
  const list = voices(), voice = list.find(item => item.name === name) ?? list.find(item => /pavel|male|мужск/i.test(item.name)) ?? list[0];
  if (!voice) return onEnd();
  hush();
  const words = new SpeechSynthesisUtterance(text);
  Object.assign(words, { voice, lang: voice.lang, rate: FAST, onend: onEnd, onerror: onEnd });
  window.speechSynthesis.speak(words);
}

export const hush = () => window.speechSynthesis?.cancel();
