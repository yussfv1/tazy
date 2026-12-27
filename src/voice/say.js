// Голос Тазы. Складывает ответ из записей, которые лежат в самом приложении: ни интернет, ни голоса устройства не нужны.
// data/voice.mp3 это одна длинная запись, а data/voice.json говорит, где в ней какое слово.
import { openLines, piecesOf } from './pieces.js';

const RATE = 24_000, MS = RATE / 1000;
const FRAME = 576, BYTES = 96; // звук нарезан на кадры по 24 мс, каждый занимает ровно 96 байт и не зависит от соседних
const SPARE = 3; // по краям берём лишние кадры: первому нужно разогнаться, последнему договорить
const CLICK = 2400; // первым в записи стоит щелчок. По нему видно, на сколько сдвигает звук именно этот браузер
const FADE = 6 * MS, SHIFT = 110; // стык сглаживаем 12 мс, а сначала двигаем кусок на доли секунды, пока волны не совпадут

let voice = null, shift = null, playing = null;

/** Открыть записи. load(путь) отдаёт указатель строкой, а звук строкой base64 или байтами. */
export async function openVoice(load) {
  if (voice) return;
  const [index, sound] = await Promise.all([load('data/voice.json'), load('data/voice.mp3')]);
  const frames = typeof sound === 'string'
    ? (from, to) => Uint8Array.from(atob(sound.slice(from * BYTES / 3 * 4, to * BYTES / 3 * 4)), letter => letter.charCodeAt(0))
    : (from, to) => sound.slice(from * BYTES, to * BYTES);
  voice = { ...openLines(JSON.parse(index)), frames };
}

const decode = async bytes => (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes.buffer)).getChannelData(0);
const loudest = sound => sound.reduce((top, value, i) => (Math.abs(value) > Math.abs(sound[top]) ? i : top), 0);

/** Весь ответ одним звуком: вырезаем кадры нужных кусков, раскодируем разом и склеиваем. */
export async function soundOf(text, split) {
  shift ??= loudest(await decode(voice.frames(0, 12))) - CLICK;
  let taken = 0;
  const cuts = piecesOf(text, voice, split).map(({ from, to, pause }) => {
    const start = from * MS + shift, length = (to - from) * MS;
    const first = Math.max(0, Math.floor(start / FRAME) - SPARE), last = Math.ceil((start + length) / FRAME) + SPARE;
    const cut = { start: start + (taken - first) * FRAME, length, pause: pause * MS, bytes: voice.frames(first, last) };
    taken += last - first;
    return cut;
  });
  const all = new Uint8Array(taken * BYTES);
  cuts.reduce((at, { bytes }) => { all.set(bytes, at); return at + bytes.length; }, 0);
  return stitch(cuts.length ? await decode(all) : [], cuts);
}

/** Куски подряд. Края заходят друг на друга: один стихает, другой нарастает, поэтому стык не щёлкает. */
export function stitch(sound, cuts) {
  const out = new Float32Array(cuts.reduce((sum, { length, pause }) => sum + length + pause, 2 * FADE));
  let at = FADE;
  for (const [i, { start, length, pause }] of cuts.entries()) {
    const back = cuts[i - 1], begin = back && !back.pause ? start + meet(sound, back.start + back.length, start) : start;
    for (let k = -FADE; k < length + FADE; k++) {
      const edge = Math.min(1, (k + FADE) / (2 * FADE), (length + FADE - k) / (2 * FADE));
      out[at + k] += (sound[begin + k] ?? 0) * (0.5 - 0.5 * Math.cos(Math.PI * edge));
    }
    at += length + pause;
  }
  return out;
}

/** На сколько подвинуть начало куска, чтобы его волна продолжила волну прежнего. Иначе на стыке слышен хрип. */
function meet(sound, end, start) {
  let best = 0, most = 0;
  for (let move = -SHIFT; move <= SHIFT; move += 2) {
    let common = 0, size = 1e-6;
    for (let k = -FADE; k < FADE; k += 2) {
      const value = sound[start + move + k] ?? 0;
      common += (sound[end + k] ?? 0) * value;
      size += value * value;
    }
    const alike = common / Math.sqrt(size);
    if (alike > most) { most = alike; best = move; }
  }
  return best;
}

/** В беззвучном режиме страница на iPhone молчит. Но ответ вслух человек попросил сам, поэтому на это время просим звук, как у видео. */
const session = type => { if (navigator.audioSession) navigator.audioSession.type = type; };

/** Сказать вслух. context: звук браузера, уже разбуженный нажатием. Прежнюю фразу обрываем. onEnd: договорил. */
export async function sayAloud(text, { context, split, onEnd }) {
  stopAloud();
  const mine = {};
  playing = mine;
  const data = await soundOf(text, split);
  if (playing !== mine) return;
  const buffer = context.createBuffer(1, Math.max(1, data.length), RATE), source = context.createBufferSource();
  buffer.copyToChannel(data, 0);
  source.buffer = buffer;
  source.onended = () => {
    if (playing !== mine) return;
    playing = null;
    session('auto');
    onEnd();
  };
  source.connect(context.destination);
  mine.stop = () => { source.stop(); session('auto'); };
  session('playback');
  source.start();
}

export function stopAloud() {
  const was = playing;
  playing = null;
  was?.stop?.();
}
