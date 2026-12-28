// Пёс говорит вслух. Обычно своим голосом: он записан заранее и лежит в приложении, см. src/voice. Можно выбрать и голос устройства,
// но только из тех, что лежат на нём самом: для онлайн-голосов браузер отправляет ответ на сервер, а в нём суммы и номера.
import { openVoice, sayAloud, stopAloud } from '../voice/say.js';
import { wake } from './voice.js';

const FAST = 1.06, WAKING = 400; // если за это время браузер не разбудил звук, значит без нажатия он не даст, мс
let broken = false, turn = 0; // broken: браузер не смог раскодировать записи. turn: старые «я договорил» больше ничего не значат

export const hasOwn = () => !broken && 'AudioContext' in window && 'OfflineAudioContext' in window;
export const voices = () => (window.speechSynthesis?.getVoices() ?? []).filter(({ lang, localService }) => localService && /^ru/i.test(lang));
export const canSpeak = () => hasOwn() || voices().length > 0;
/** Список голосов браузер загружает не сразу. */
export const onVoices = callback => window.speechSynthesis?.addEventListener('voiceschanged', callback);

const WORDS = [
  [/PDF/g, 'пэ дэ эф'], [/CSV/g, 'си эс ви'], [/IBAN/g, 'айбан'], [/KZ/g, 'ка зет'], [/Kaspi/g, 'Каспи'], [/eGov(\.kz| Mobile)?/g, 'е гов'],
  [/Enigma/g, 'Энигма'], [/Chrome/g, 'Хром'], [/Edge/g, 'Эдж'],
];

const SECRET = /₸|[A-Z]{1,4}\d|\d{5}/;

/** Если рядом чужие, фразы с суммами и номерами вслух не говорим. split: какие слова это номера счетов, в файле они бывают любыми. */
export function withoutSecrets(text, split = () => []) {
  const isSecret = part => SECRET.test(part) || split(part).some(({ id }) => id);
  return isSecret(text) ? [...text.split(/(?<=[.!?])\s+/).filter(part => !isSecret(part)), 'Суммы и номера показал на экране.'].join(' ') : text;
}

/** Текст с экрана → текст для голоса устройства: «ACC0162» читаем как «счёт 162», а «900 000 ₸» как «девятьсот тысяч тенге». */
export function aloud(text, { hide = false, split } = {}) {
  const plain = text.replace(/[\u00A0\u202F]/g, ' ');
  let words = (hide ? withoutSecrets(plain, split) : plain).replace(/(\d) (?=\d{3}(?!\d))/g, '$1').replace(/₸/g, 'тенге').replace(/→/g, 'на')
    .replace(/(сч[её]т[а-я]*|владельц[а-я]+) [A-Z]{2,}[\dA-Z]*?0*(\d{1,4})(?![\dA-Z])/gi, '$1 $2')
    .replace(/(?<![A-Z\d])[A-Z]{2,4}[\dA-Z]*?0*(\d{1,4})(?![\dA-Z])/g, 'счёт $1').replace(/(?<![A-Z\d])T0*(\d+)/g, '$1');
  for (const [from, to] of WORDS) words = words.replace(from, to);
  return words.replace(/[«»]/g, '').replace(/ – /g, ', ').replace(/\s+/g, ' ').trim();
}

/**
 * Сказать вслух. Прежнюю фразу обрываем: свежий ответ важнее. name: какой голос устройства выбрал человек, пусто значит свой голос пса.
 * split: какие слова ответа это номера счетов. load: где лежат записи.
 */
export function speak(text, { name = '', hide = false, split, load, onEnd = () => {} } = {}) {
  hush();
  const mine = ++turn, done = () => { if (mine === turn) onEnd(); };
  if (hasOwn() && !voices().some(item => item.name === name)) {
    own(text, { hide, split, load, mine, done }).catch(() => {
      broken = true;
      if (mine === turn) byDevice(aloud(text, { hide, split }), name, done);
    });
  } else byDevice(aloud(text, { hide, split }), name, done);
}

async function own(text, { hide, split, load, mine, done }) {
  const context = wake(); // будим сразу, пока браузер помнит нажатие
  await openVoice(load);
  if (context.state !== 'running') await Promise.race([context.resume(), new Promise(resolve => { setTimeout(resolve, WAKING); })]);
  if (mine !== turn) return;
  if (context.state === 'running') await sayAloud(hide ? withoutSecrets(text, split) : text, { context, split, onEnd: done });
  else done();
}

function byDevice(text, name, onEnd) {
  const list = voices(), voice = list.find(item => item.name === name) ?? list.find(item => /pavel|male|мужск/i.test(item.name)) ?? list[0];
  if (!voice) return onEnd();
  const words = new SpeechSynthesisUtterance(text);
  Object.assign(words, { voice, lang: voice.lang, rate: FAST, onend: onEnd, onerror: onEnd });
  window.speechSynthesis.speak(words);
}

/** Замолчать. */
export function hush() {
  turn++;
  stopAloud();
  window.speechSynthesis?.cancel();
}
