// Голос пса: правильно ли он читает числа и для всех ли его ответов есть записи.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { alarmText, isNumber, splitSecrets } from '../src/dog/talk.js';
import { QUESTIONS, reply } from '../src/mind/reply.js';
import { REST, cover, join, openLines } from '../src/voice/pieces.js';
import { stitch } from '../src/voice/say.js';
import { spoken } from '../src/voice/words.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url));
const result = analyze(readTransactions(read('data/transactions.csv').toString('utf8')).rows);
const index = JSON.parse(read('data/voice.json')), sound = read('data/voice.mp3'), records = openLines(index);
const said = text => spoken(text).map(list => list.map(({ word, mark }) => word + mark).join(' ')).join(' ');

test('числа звучат словами, и окончания у них верные', () => {
  const pairs = [
    ['Счёт ACC0162 получил 900\u00A0000\u00A0₸.', 'счёт сто шестьдесят два получил девятьсот тысяч тенге.'],
    ['Откройте ACC1204.', 'откройте счёт двенадцать ноль четыре.'],
    ['Позвоните владельцу ACC0217.', 'позвоните владельцу счёта двести семнадцать.'],
    ['Последний был 29 ноября, 23:05.', 'последний был двадцать девятого ноября, двадцать три ноль пять.'],
    ['С 10 по 11 ноября прислали деньги.', 'с десятого до одиннадцатого ноября прислали деньги.'],
    ['На 60 выдуманных городах.', 'на шестидесяти выдуманных городах.'],
    ['Через 21 минуту ушло 97%.', 'через двадцать одну минуту ушло девяносто семь процентов.'],
    ['Разошлись по 3 счетам, пришли от 5 человек.', 'разошлись по трём счетам, пришли от пяти человек.'],
    ['Сумма в 2,5 раза выше обычной.', 'сумма в два с половиной раза выше обычной.'],
    ['Проверил 1000 переводов, нашёл 1 дело.', 'проверил тысячу переводов, нашёл одно дело.'],
    ['Моложе 30 дней здесь 2 счёта.', 'моложе тридцати дней здесь два счёта.'],
    ['Риск у ACC0162 88 из 100.', 'риск у счёта сто шестьдесят два, восемьдесят восемь из ста.'],
    ['Между ACC0162 и ACC0170 пусто.', 'между счетами сто шестьдесят два и сто семьдесят пусто.'],
    ['Чаще всего с 14:00 до 15:00: 12 из 102.', 'чаще всего с четырнадцати до пятнадцати часов: двенадцать, а всего сто два.'],
  ];
  for (const [text, words] of pairs) assert.equal(said(text), words);
});

test('длинную сумму пёс округляет и сам говорит, что примерно', () => {
  assert.equal(said('Вместе 22\u00A0513\u00A0020\u00A0₸.'), 'вместе примерно двадцать два миллиона пятьсот тысяч тенге.');
  assert.equal(said('Там 846\u00A0900\u00A0₸.'), 'там примерно восемьсот сорок семь тысяч тенге.');
  assert.equal(said('Там около 5\u00A0000\u00A0₸.'), 'там примерно пять тысяч тенге.');
});

test('записи целые, и каждое слово указателя лежит внутри звука', () => {
  assert.equal(sound.length % 96, 0);
  for (let i = 0; i < sound.length; i += 96) if (sound[i] !== 0xFF) assert.fail(`кадр ${i / 96} сбился`);
  const end = sound.length / 96 * 24;
  for (const [text, start, steps, edges, tones] of index) {
    const words = text.split(' ').length;
    assert.equal(steps.length, 2 * words - 1, text);
    assert.equal(edges.length, 2 * words, text);
    assert.equal(tones.length, 2 * words, text);
    assert.ok(steps.every(step => step >= 0) && start + steps.reduce((sum, step) => sum + step, 0) < end, text);
  }
});

const can = { watch: true, above: true, hear: true, speak: true, install: false };
const EMPTY = {
  result: null, crypto: null, file: null, now: Date.UTC(2026, 11, 28, 12), subject: null, marked: [], shown: null, watching: false, waiting: 0,
  above: false, looking: null, hide: false, speaking: false, limit: 70, eyes: 'ничего не видит', can,
};
const WORLD = { ...EMPTY, result, file: 'transactions.csv', eyes: 'видит только файл transactions.csv' };
const split = text => splitSecrets(text, word => isNumber(word, result))
  .map(({ text: part, secret }) => ({ text: part, id: Boolean(secret) && !part.endsWith('₸') && !/^\d{1,3}$/.test(part) }));
/** Предложения, для которых не хватает записей. */
const lost = text => spoken(text, split).filter(sentence => !cover(sentence, records)).map(list => list.map(({ word }) => word).join(' '));

test('на учебном файле и без файла записан каждый ответ на обычные вопросы', () => {
  const answers = [WORLD, EMPTY].flatMap(world => Object.values(QUESTIONS).map(question => reply(question, world).say));
  assert.deepEqual([REST, 'Привет! Я Тазы.', 'Внимание.', 'Гав!', 'Суммы и номера показал на экране.', ...answers].flatMap(lost), []);
});

test('про любое дело, счёт и тревогу учебного файла пёс расскажет вслух', () => {
  const asked = ['Почему такой риск?', 'Что с ним делать?', 'Где сейчас деньги?', 'О чём спросить владельца?', 'Объясни это'];
  const subjects = [
    ...result.cases.map(({ number }) => ({ type: 'case', id: number })), ...[...result.accounts.keys()].map(id => ({ type: 'account', id })),
  ];
  const answers = subjects.flatMap(subject => asked.map(question => reply(question, { ...WORLD, subject }).say));
  const alarms = result.cases.map(item => {
    const row = item.rows.at(-1);
    return alarmText({ item, row, trail: item.rows, next: null, late: false }).map(part => part.strong ?? part.wide ?? part).join('');
  });
  assert.deepEqual([...new Set([...answers, ...alarms].flatMap(lost))], []);
});

test('куски складываются подряд, а на стыке нет щелчка', () => {
  const wave = Float32Array.from({ length: 48_000 }, (_, i) => Math.sin(i / 30) / 2);
  const whole = stitch(wave, [{ start: 4800, length: 4800, pause: 0 }, { start: 20_000, length: 4800, pause: 240 }]);
  assert.equal(whole.length, 2 * 144 + 9600 + 240);
  const steps = whole.slice(1).map((value, i) => Math.abs(value - whole[i]));
  assert.ok(Math.max(...steps) < 0.03, 'громкость скачет');
  const [sentence] = spoken('Откройте файл.'), list = join(sentence, [
    { line: 0, at: 0, own: { from: 100, to: 400 } }, { line: 0, at: 1, own: { from: 420, to: 700 } },
  ]);
  assert.deepEqual(list, [{ from: 100, to: 700, pause: 400 }]);
});

test('старый выбор голоса браузера не мешает: у пса теперь свой голос', async () => {
  const saved = JSON.stringify({ speak: true, voice: 'Microsoft Irina Desktop' }), before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => saved }, configurable: true });
  const { savedSettings } = await import('../src/ui/dog-settings.js'), { speak, speaker } = savedSettings();
  if (before) Object.defineProperty(globalThis, 'localStorage', before);
  else delete globalThis.localStorage;
  assert.deepEqual({ speak, speaker }, { speak: true, speaker: '' });
});
