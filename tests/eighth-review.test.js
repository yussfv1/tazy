// Восьмой разбор: пёс меняет настройки только по прямой просьбе, считает ровно то, о чём спросили, и не теряет чужую валюту и таблицы.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { analyze } from '../src/core/analyze.js';
import { askAbout, checkAnswer } from '../src/core/ask-ai.js';
import { readTransactions } from '../src/core/csv.js';
import { transfersCsv } from '../src/core/results.js';
import { findWallets } from '../src/crypto/match.js';
import { looksLikeCoins, readCoins } from '../src/crypto/read.js';
import { stillIn } from '../src/crypto/words.js';
import { aloud } from '../src/dog/speech.js';
import { reply } from '../src/mind/reply.js';
import { reasonsCsv } from '../src/report/table.js';
import { Guard } from '../tools/guard/guard.mjs';
import { morningLetter } from '../tools/guard/letters.mjs';
import { placeOf } from '../tools/guard/place.mjs';
import { pay, study } from './help.js';

const open = name => readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8');
const { rows } = readTransactions(open('transactions.csv')), result = analyze(rows);
const crypto = { wallets: findWallets(result, readCoins(open('crypto.csv')).rows) };
const WORLD = {
  result, crypto: null, file: 'transactions.csv', now: Date.UTC(2026, 11, 28, 12), subject: null, marked: [], shown: null,
  watching: false, waiting: 0, above: false, looking: null, hide: false, speaking: false, limit: 70, eyes: 'видит только файл',
  can: { watch: true, above: true, hear: true, speak: true, install: false },
};
const plain = text => text.replace(/\s/g, ' ');
const ask = (question, world = {}) => {
  const answer = reply(question, { ...WORLD, ...world });
  return { ...answer, say: plain(answer.say) };
};
const CASE = { subject: { type: 'case', id: 4 } };

test('«не отключай» и «как отключить?» это не просьбы: настройки остаются как были', () => {
  for (const [question, world] of [
    ['Не отключай дежурство', { watching: true }], ['Как выключить дежурство?', { watching: true }],
    ['Не меняй порог на 95'], ['Как поставить порог 95?'], ['При риске 95 ты залаешь?'],
    ['Не выключай скрытие сумм', { hide: true }], ['Не показывай суммы', { hide: true }], ['Как вернуть суммы?', { hide: true }],
    ['Как включить озвучку?'], ['Не молчи', { speaking: true }], ['Не своди глаз', { watching: true }], ['Включи свет'],
    ['Следи без остановки', { watching: true }], ['Верни озвучку, я тебя не слышу', { speaking: true }], ['Не сворачивайся', { above: true }],
    // суммы уже спрятаны: просьба спрятать их ещё раз не должна их открыть
    ...['Закрой суммы', 'Чтобы суммы не было видно', 'Спрячь-ка суммы, я экран показываю', 'Перестань показывать цифры'].map(text => [text, { hide: true }]),
  ]) assert.equal(ask(question, world).now, null, question);
});

test('а прямую просьбу пёс выполняет, и «не прячь» значит «покажи»', () => {
  for (const [question, now, world] of [
    ['Перестань следить', { what: 'watch', on: false }, { watching: true }], ['Не следи за файлом', { what: 'watch', on: false }, { watching: true }],
    ['Лай, если риск от 95', { what: 'limit', value: 95 }], ['Спрячь суммы', { what: 'hide', on: true }],
    ['Перестань показывать суммы', { what: 'hide', on: true }], ['Не прячь суммы', { what: 'hide', on: false }, { hide: true }],
    ['Выключи скрытие сумм', { what: 'hide', on: false }, { hide: true }], ['Верни цифры', { what: 'hide', on: false }, { hide: true }],
    ['Закрой суммы', { what: 'hide', on: true }], ['Раскрой скрытые суммы', { what: 'hide', on: false }, { hide: true }],
    ['Закончи дежурство', { what: 'watch', on: false }, { watching: true }], ['Ни звука', { what: 'speak', on: false }, { speaking: true }],
    ['Отвечай вслух', { what: 'speak', on: true }], ['Не говори вслух', { what: 'speak', on: false }, { speaking: true }],
  ]) assert.deepEqual(ask(question, world).now, now, question);
});

test('порог ниже 70 ничего бы не менял, поэтому пёс его не ставит и говорит почему', () => {
  const { now, say, more } = ask('Поставь порог 60');
  assert.equal(now, null);
  assert.match(say, /от 70/);
  assert.match(plain(more.join(' ')), /Меньше 70 порог не поставить/);
  assert.equal(result.cases.filter(({ score }) => score < 70).length, 0);
});

test('отметку пёс ставит только по просьбе, а не на вопрос о ней', () => {
  for (const question of ['Ты отметил дело 4?', 'Почему дело 4 не отмечено для проверки?', 'Как отметить дело 4?']) {
    const { now, buttons } = ask(question, CASE);
    assert.equal(now, null, question);
    assert.ok(buttons.some(({ what }) => what === 'mark'), question);
  }
  const wrong = ask('Отметь операцию 9999 для проверки', CASE);
  assert.deepEqual([wrong.topic, wrong.now], ['missing', null], 'такой операции нет, а открытое дело тут ни при чём');
  assert.equal(ask('Поставь на это дело галочку', CASE).now?.what, 'mark');
  assert.deepEqual(ask('Отметь дело 4').now, { what: 'mark', on: true, type: 'case', id: 4 });
  assert.deepEqual(ask('Отметь это для проверки', CASE).now, { what: 'mark', on: true, type: 'case', id: 4 });
});

test('границы суммы: «меньше», «до», «не больше» и «ровно» это разное', () => {
  const count = fits => rows.filter(({ amount }) => fits(amount)).length;
  for (const [question, fits] of [
    ['Сколько переводов меньше 5000?', sum => sum < 5000], ['Сколько переводов до 5000?', sum => sum <= 5000],
    ['Сколько переводов не больше 5000?', sum => sum <= 5000], ['Сколько переводов больше 5000?', sum => sum > 5000],
    ['Сколько переводов не меньше 5000?', sum => sum >= 5000], ['Сколько переводов ровно по 49900 тенге?', sum => sum === 49_900],
  ]) assert.match(ask(question).say, new RegExp(`: ${count(fits)} перевод`), question);
});

test('дни от и до, опасные с условием и город, которого нет', () => {
  const between = rows.filter(({ time }) => time >= Date.UTC(2026, 10, 23) && time < Date.UTC(2026, 10, 25)).length;
  for (const question of ['Сколько переводов с 23 по 24 ноября?', 'что было между 23 и 24 ноября'])
    assert.match(ask(question).say, new RegExp(`^С 23 ноября до 24 ноября: ${between} `), question);
  const large = rows.filter(({ amount, risk }) => amount > 500_000 && risk.score >= 70).length;
  assert.match(ask('Сколько опасных переводов на сумму более 500000?').say, new RegExp(`^Больше 500 000 ₸: ${large} опасных`));
  assert.equal(ask('Покажи операции в Москве').say, 'Такого города в файле нет.');
  for (const question of ['В каком городе больше опасных?', 'По регионам'])
    assert.match(ask(question).say, /^Больше всего опасных переводов даёт/, question);
  assert.match(ask('Что было с понедельника по среду?').say, /^С 23 ноября до 25 ноября/);
});

test('деньги на счетах: чат и экран «Опасные» считают одинаково, даже если открыты кошельки', () => {
  for (const coins of [null, crypto]) {
    const left = stillIn(result.cases, coins).reduce((sum, one) => sum + one.left, 0).toLocaleString('ru-RU').replace(/\s/g, ' ');
    assert.ok(ask('Сколько денег ещё на счетах?', { crypto: coins, ...CASE }).say.includes(left), left);
  }
  assert.notEqual(stillIn(result.cases, crypto).length, stillIn(result.cases, null).length);
});

test('«Телепорт»: своя первая оплата не считается украденной', () => {
  const life = ['02', '04', '05', '07'].map((day, i) => pay(`2026-11-${day} 1${i}:20`, 'A', 'друг', 5000 + i * 100, { city: 'Астана' }));
  const { cases: [found] } = study([
    ...life, pay('2026-11-10 12:00', 'A', 'сосед', 2660, { channel: 'card', city: 'Астана' }),
    pay('2026-11-10 12:20', 'A', 'чужой', 95_000, { channel: 'card', city: 'Шымкент' }),
    pay('2026-11-10 12:30', 'A', 'чужой', 97_550, { channel: 'card', city: 'Шымкент' }),
  ]);
  assert.equal(found.kind, 'teleport');
  assert.deepEqual([found.amount, found.now.left], [192_550, 192_550]);
});

test('продавец платит поставщику из выручки: вопросы есть, тревоги нет. Копил один день: тревога', () => {
  const days = many => Array.from({ length: 10 }, (_, i) =>
    pay(`2026-11-${String(many ? 2 + i % 6 : 7).padStart(2, '0')} ${10 + i % 8}:15`, `покупатель ${i}`, 'продавец', 14_000 + i * 900));
  const supply = pay('2026-11-10 12:00', 'продавец', 'поставщик', 160_000), others = Array.from({ length: 40 }, (_, i) =>
    pay(`2026-11-${String(1 + i % 20).padStart(2, '0')} 09:30`, `кто-то ${i}`, `ещё ${i}`, 9000 + i * 100));
  const honest = study([...days(true), supply, ...others]);
  assert.deepEqual(honest.kinds, []);
  assert.ok(supply.risk.score >= 40 && supply.risk.score < 70);
  assert.match(supply.risk.reasons.map(({ text }) => text).join(' '), /похоже на выручку продавца/);
  study([...days(false), supply, ...others]);
  assert.ok(supply.risk.score >= 70);
});

const HEAD = 'Дата;Отправитель;Получатель;Сумма';
test('валюта в названии колонки или рядом: доллары не становятся тенге ни в одном из двух файлов', () => {
  const line = '\n24.11.2026 10:00;A;B;250000';
  assert.match(readTransactions(`${HEAD} (USD)${line}`).error, /в другой валюте/);
  assert.match(readTransactions(`${HEAD}, $${line}`).error, /в другой валюте/);
  for (const ours of ['', ' (тенге)', ', ₸']) assert.equal(readTransactions(`${HEAD}${ours}${line}`).rows[0].amount, 250_000);
  const [head, ...coins] = open('crypto.csv').trim().split(/\r?\n/), add = (title, value) => [title, ...coins.map(one => `${one},${value}`)].join('\n');
  assert.equal(readCoins(add(`${head},currency`, 'USD')).rows.length, 0);
  // сумма уже в тенге, а рядом стоит название монеты
  assert.equal(readCoins(add(`${head.replace('amount', 'amount_kzt')},currency`, 'USDT')).rows.length, coins.length);
});

test('три цифры после точки понимаем и рядом со знаком ₸', () => {
  const text = `${HEAD}\n24.11.2026 10:00;1;B;1500.000 ₸\n24.11.2026 10:01;1;B;500.000 ₸`;
  assert.deepEqual(readTransactions(text).rows.map(({ amount }) => amount), [1500, 500]);
});

test('таблица переводов с колонкой «кошелёк» это переводы, а не второй файл', () => {
  assert.equal(looksLikeCoins(`${HEAD};Кошелёк\n`), false);
  assert.equal(looksLikeCoins(reasonsCsv(rows, crypto.wallets)), false);
  assert.equal(looksLikeCoins(open('crypto.csv')), true);
});

test('доли секунды переживают сохранение: порядок переводов не меняется', () => {
  const text = 'transaction_id,timestamp,sender_account,receiver_account,amount\nT1,2026-11-24 10:00:00.900,A,B,100\nT2,2026-11-24 10:00:00.100,B,C,100';
  const first = readTransactions(text).rows, again = readTransactions(transfersCsv(first.map(row => ({ ...row, age: '' })))).rows;
  assert.deepEqual([first, again].map(list => list.map(({ id }) => id)), [['T2', 'T1'], ['T2', 'T1']]);
});

test('прячем суммы: номер из одних цифр пёс вслух тоже не называет', () => {
  const said = aloud('Счёт 123456789012 спокойный. Всё хорошо.', { hide: true });
  assert.doesNotMatch(said, /\d/);
  assert.match(said, /Всё хорошо/);
  const split = text => text.split(/( )/).map(part => ({ text: part, id: part === 'Иванов' }));
  assert.doesNotMatch(aloud('Счёт Иванов спокойный.', { hide: true, split }), /Иванов/);
});

test('номер карты, которого не было в вопросе, пёс подчёркивает так же, как номер счёта', () => {
  const question = askAbout(result.accounts.get('ACC0162'));
  assert.deepEqual(checkAnswer('[С1] получил на карту 100 от клиента [П1].', question).wrong, ['100']);
});

const guarded = async (folder, trouble = []) => {
  const guard = new Guard(placeOf(folder), { on: { rows: () => {}, bark: () => {}, trouble: words => trouble.push(words) } });
  await guard.start();
  return guard;
};

test('таблица перестала читаться: утреннее письмо не говорит, что всё спокойно', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'tazy-'));
  try {
    writeFileSync(join(folder, 'a.csv'), `${HEAD}\n24.11.2026 10:00;A;B;5000\n`);
    const guard = await guarded(folder);
    assert.match(morningLetter(guard.take()).subject, /Всё спокойно/);
    writeFileSync(join(folder, 'a.csv'), 'имя,телефон\nслишком,короткая\n');
    await guard.look();
    writeFileSync(join(folder, 'b.csv'), `${HEAD}\n24.11.2026 11:00;C;D;5000\n`); // другой файл в порядке, но о первом не забываем
    await guard.look();
    const { subject, text } = morningLetter(guard.take());
    assert.match(subject, /Не могу прочитать таблицу/);
    assert.match(text, /не проверяю/);
  } finally { rmSync(folder, { recursive: true }); }
});

test('в папке очень много таблиц: новую пёс читает всегда, а о лишних говорит', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'tazy-')), old = join(folder, 'old'), trouble = [];
  try {
    mkdirSync(old);
    for (let i = 0; i < 501; i++) {
      const file = join(old, `${String(i).padStart(3, '0')}.csv`);
      writeFileSync(file, `${HEAD}\n24.11.2026 10:00;A${i};B;5000\n`);
      utimesSync(file, 1_700_000_000 + i, 1_700_000_000 + i);
    }
    const guard = await guarded(old, trouble);
    writeFileSync(join(old, 'я.csv'), `${HEAD}\n25.11.2026 10:00;новый;B;5000\n`);
    await guard.look();
    assert.ok(guard.rows.some(({ from }) => from === 'новый'));
    assert.match(trouble.join(' '), /больше 500, читаю самые новые/);
  } finally { rmSync(folder, { recursive: true }); }
});
