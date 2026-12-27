// Лай. Собираем его сами из двух волн и шума, запись для него не нужна. Слова пёс говорит в speech.js.
let sound = null;

/** Звук браузера один на всё приложение. Включить его можно только из нажатия, поэтому будим при каждом удобном случае. */
export function wake() {
  sound ??= new AudioContext();
  sound.resume().catch(() => {}); // без нажатия браузер откажет, это не ошибка
  return sound;
}

/** Два раза «гав». */
export function bark(times = 2) {
  const context = wake();
  for (let i = 0; i < times; i++) woof(context, context.currentTime + 0.05 + i * 0.3, i ? 0.92 : 1);
}

/** Один «гав»: высота быстро взлетает и падает, а два фильтра делают из жужжания голос. */
export function woof(context, start, pitch = 1) {
  const end = start + 0.2, volume = context.createGain(), throat = context.createWaveShaper();
  throat.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 3));
  volume.gain.setValueAtTime(0.0001, start);
  volume.gain.exponentialRampToValueAtTime(0.5, start + 0.018);
  volume.gain.exponentialRampToValueAtTime(0.0001, end);

  const voice = context.createOscillator();
  voice.type = 'sawtooth';
  voice.frequency.setValueAtTime(170 * pitch, start);
  voice.frequency.exponentialRampToValueAtTime(430 * pitch, start + 0.045);
  voice.frequency.exponentialRampToValueAtTime(140 * pitch, end);

  const breath = context.createBufferSource();
  const noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.2), context.sampleRate);
  const quiet = context.createGain();
  noise.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
  breath.buffer = noise;
  quiet.gain.value = 0.28;

  for (const [frequency, sharpness] of [[640, 2.2], [1350, 3]]) {
    const mouth = context.createBiquadFilter();
    Object.assign(mouth, { type: 'bandpass' });
    mouth.frequency.value = frequency * pitch;
    mouth.Q.value = sharpness;
    voice.connect(mouth);
    breath.connect(quiet).connect(mouth);
    mouth.connect(throat);
  }
  throat.connect(volume).connect(context.destination);
  for (const source of [voice, breath]) { source.start(start); source.stop(end); }
}
