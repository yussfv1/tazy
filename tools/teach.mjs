// Учит нейросеть пса понимать вопросы и записывает её в src/mind/weights.js. Библиотек нет, всё считаем сами.
// Запуск: npm run teach. Нужен, когда поправили вопросы в tools/questions/ или устройство сети в src/mind/net.js.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomFrom } from '../src/fox/town.js';
import { PIECES, WIDTH, forward, guess, piecesOf, startOf, unpack, wordsOf } from '../src/mind/net.js';

// сколько раз проходим все темы, насколько смело учимся, насколько не уверены даже в верном ответе и какую долю кусочков
// слова прячем: так сеть не держится за одно слово
const ROUNDS = 500, STEP = 0.35, SOFT = 0.06, HIDE = 0.3;
export const EXTRA = ['тазы', 'слушай', 'скажи', 'подскажи', 'пожалуйста', 'а', 'ну', 'можешь', 'мне', 'пёс', 'вот', 'короче', 'блин', 'сейчас'];

/** Отпечаток фраз. Лежит рядом с сетью, и по нему тест видит, что её забыли переучить. */
export const printOf = questions => createHash('sha256')
  .update(questions.map(({ topic, text }) => `${topic}: ${text}`).join('\n')).digest('hex').slice(0, 16);

/** Фразы из файла: [{ topic, text }] */
export function readQuestions(name) {
  const list = [];
  let topic = null;
  for (const line of readFileSync(new URL(`./questions/${name}.txt`, import.meta.url), 'utf8').split(/\r?\n/)) {
    if (line.startsWith('# ')) topic = line.slice(2).trim();
    else if (topic && line.trim()) list.push(...line.split(' / ').map(text => ({ topic, text: text.trim() })).filter(({ text }) => text));
  }
  return list;
}

/** «{покажи|открой} опасные» → «покажи опасные» или «открой опасные» */
const choose = (text, pick) => text.replace(/\{([^}]*)\}/g, (_, variants) => pick(variants.split('|')));

/** Начала всех слов с уроков, по одному разу. */
const startsOf = questions => [...new Set(questions.flatMap(({ text }) => wordsOf(text)).map(startOf))].sort().join(' ');

/** Та же фраза, как её мог бы набрать живой человек: с опечаткой, без одного слова или с лишним. */
function alive(words, { chance, whole, pick }) {
  let list = [...words];
  if (list.length > 3 && chance(0.25)) list.splice(whole(0, list.length - 1), 1);
  if (chance(0.3)) list = chance(0.7) ? [pick(EXTRA), ...list] : [...list, pick(EXTRA)];
  if (chance(0.3)) {
    const i = whole(0, list.length - 1), word = list[i], at = whole(0, Math.max(0, word.length - 2)), start = word.slice(0, at);
    if (word.length > 3) list[i] = pick([
      start + word.slice(at + 1), start + word[at] + word.slice(at), start + word[at + 1] + word[at] + word.slice(at + 2),
    ]);
  }
  return list;
}

export function teach(questions, { rounds = ROUNDS, seed = 7 } = {}) {
  const random = randomFrom(seed), topics = [...new Set(questions.map(({ topic }) => topic))];
  const net = {
    topics, input: new Float64Array(PIECES * WIDTH), output: new Float64Array(topics.length * WIDTH), bias: new Float64Array(topics.length),
  };
  for (const layer of [net.input, net.output]) for (let i = 0; i < layer.length; i++) layer[i] = (random.next() - 0.5) * 0.4;

  // Все темы показываем одинаково часто, иначе сеть любила бы те, у которых список длиннее. Шаблоны и готовые фразы берём пополам
  const lists = topics.map(topic => questions.filter(item => item.topic === topic).map(({ text }) => text));
  const parts = lists.map(list => [list.filter(text => text.includes('{')), list.filter(text => !text.includes('{'))].filter(part => part.length));
  const steps = rounds * topics.length * 10;
  for (let i = 0; i < steps; i++) {
    const right = random.whole(0, topics.length - 1), text = choose(random.pick(random.pick(parts[right])), random.pick);
    learn(net, piecesOf(alive(wordsOf(text), random)).filter(() => !random.chance(HIDE)), right, STEP * (1 - i / steps) + 0.01);
  }
  return net;
}

/** Один шаг обучения: сеть ответила, и мы чуть сдвигаем её числа в сторону верного ответа. */
function learn(net, cells, right, step) {
  if (!cells.length) return;
  const { middle, shares } = forward(net, cells), back = new Float64Array(WIDTH), many = shares.length;
  for (let topic = 0; topic < many; topic++) {
    const wanted = topic === right ? 1 - SOFT : SOFT / (many - 1), miss = (wanted - shares[topic]) * step;
    for (let k = 0; k < WIDTH; k++) {
      const place = topic * WIDTH + k;
      back[k] += miss * net.output[place];
      net.output[place] += miss * middle[k];
    }
    net.bias[topic] += miss * 0.1;
  }
  const share = 1 / Math.sqrt(cells.length);
  for (const cell of cells) for (let k = 0; k < WIDTH; k++) net.input[cell * WIDTH + k] += back[k] * share;
}

/** Сжимаем каждое число до одного байта. Сеть становится в восемь раз меньше, а отвечает так же. */
export function pack({ topics, input, output, bias }) {
  const scale = {}, text = {};
  for (const [name, layer] of Object.entries({ input, output, bias })) {
    scale[name] = Number((layer.reduce((most, value) => Math.max(most, Math.abs(value)), 0) / 127).toPrecision(6));
    text[name] = Buffer.from(Int8Array.from(layer, value => Math.round(value / scale[name])).buffer).toString('base64');
  }
  return { topics, scale, ...text };
}

/** Экзамен: сколько вопросов сеть поняла верно и где ошиблась. near: верная тема есть среди трёх первых. */
export function exam(net, questions) {
  const said = questions.map(item => ({ ...item, said: guess(item.text, net) }));
  const wrong = said.filter(item => item.said[0].topic !== item.topic);
  return {
    all: said.length, right: said.length - wrong.length, wrong,
    near: said.filter(item => item.said.slice(0, 3).some(({ topic }) => topic === item.topic)).length,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lessons = readQuestions('teach'), began = Date.now(), 
    packed = { lessons: printOf(lessons), starts: startsOf(lessons), ...pack(teach(lessons)) }, net = unpack(packed);
  const file = `// Нейросеть пса. Файл собран машиной (npm run teach), руками его не правят. Как она работает, написано в net.js.\nexport `
    + `const NET = ${JSON.stringify(packed, null, 2)};\n`;
  writeFileSync(new URL('../src/mind/weights.js', import.meta.url), file);
  console.log(`Выучил ${lessons.length} фраз и шаблонов на ${packed.topics.length} тем за ${Math.round((Date.now() - began) / 1000)} с. `
    + `Размер ${Math.round(file.length / 1024)} КБ.`);
  for (const [name, title] of [['exam', 'Экзамен'], ['exam-talk', 'Разговорная речь']]) {
    const { all, right, near, wrong } = exam(net, readQuestions(name)), share = count => `${(count / all * 100).toFixed(1).replace('.', ',')}%`;
    console.log(`${title}: понял ${right} из ${all}, ${share(right)}. Верная тема среди трёх первых: ${share(near)}.`);
    if (process.argv.includes('--wrong')) for (const { text, topic, said } of wrong) console.log(`  «${text}»: это ${topic}, а сеть решила `
      + `${said[0].topic} (${Math.round(said[0].share * 100)}%)`);
  }
}
