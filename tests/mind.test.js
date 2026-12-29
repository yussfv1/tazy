// Мозг пса: понимает ли он вопросы и не выдумывает ли ответы.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { analyze } from '../src/core/analyze.js';
import { moneyIn } from '../src/core/cases.js';
import { readTransactions } from '../src/core/csv.js';
import { total } from '../src/core/ledger.js';
import { money } from '../src/core/words.js';
import { aloud } from '../src/dog/speech.js';
import { whichOf } from '../src/mind/about-which.js';
import { unpack, wordsOf } from '../src/mind/net.js';
import { digits } from '../src/mind/numbers.js';
import { QUESTIONS, reply } from '../src/mind/reply.js';
import { NET } from '../src/mind/weights.js';
import { EXTRA, exam, printOf, readQuestions } from '../tools/teach.mjs';

const result = analyze(readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8')).rows);
const can = { watch: true, above: true, hear: true, speak: true, install: false };
const EMPTY = {
  result: null, crypto: null, file: null, now: Date.UTC(2026, 11, 28, 12), subject: null, marked: [], shown: null, watching: false, waiting: 0,
  above: false, looking: null, hide: false, speaking: false, limit: 70, eyes: 'ничего не видит', can,
};
const WORLD = { ...EMPTY, result, file: 'transactions.csv', eyes: 'видит только файл transactions.csv' };
const plain = text => text.replace(/[\u00A0\u202F]/g, ' ');
const said = (question, world = WORLD) => { const answer = reply(question, world); return plain([answer.say, ...answer.more].join(' ')); };

test('сеть понимает хотя бы 88 из 100 вопросов, которых не видела', () => {
  const { all, right, near } = exam(unpack(NET), readQuestions('exam'));
  assert.ok(all > 200, 'в экзамене мало вопросов');
  assert.ok(right / all >= 0.88, `поняла ${right} из ${all}`);
  assert.ok(near / all >= 0.95, `верная тема среди трёх первых: ${near} из ${all}`);
});

test('понимает, когда пишут как другу: со сленгом и без запятых', () => {
  const { all, right, near } = exam(unpack(NET), readQuestions('exam-talk'));
  assert.ok(all > 80 && right / all >= 0.9 && near / all >= 0.95, `поняла ${right} из ${all}`);
  const asks = {
    'привет как дела': 'mood', 'здарова братан чё каво': 'mood', 'кароче кто бабки увёл': 'where', 'есть тут кидалы': 'danger', 'фывапр': 'unsure', 'ахахах': 'laugh',
    'мне кинули деньги на карту': 'stranger', '2+2': 'sum', 'хз': 'dunno', 'не хочу жить': 'sad',
  };
  for (const [question, topic] of Object.entries(asks)) assert.equal(reply(question, WORLD).topic, topic, question);
  assert.match(said('не хочу жить'), /112/);
  assert.match(said('Меня зовут Асель'), /Приятно познакомиться, Асель/);
});

test('помнит, что сам предложил: «да», «нет», «ещё» и «объясни проще»', () => {
  const talk = lines => lines.reduce((last, line, turn) => reply(line, { ...WORLD, last, turn, subject: last?.subject ?? null }), null);
  assert.equal(talk(['привет как дела', 'норм']).topic, 'fine');
  assert.equal(talk(['привет как дела', 'норм', 'да']).topic, 'first');
  assert.equal(talk(['привет как дела', 'не очень']).topic, 'sad');
  assert.equal(talk(['расскажи шутку', 'ещё']).topic, 'joke');
  assert.equal(talk(['расскажи шутку', 'нет']).topic, 'no');
  assert.notEqual(talk(['расскажи шутку', 'ещё']).say, talk(['расскажи шутку']).say);
  assert.match(talk(['с чего начать', 'объясни проще']).say, /^Сумму разделили/);
});

test('экзамен честный: ни одного вопроса из него нет в уроках', () => {
  const open = text => {
    const found = text.match(/\{([^}]*)\}/);
    return found ? found[1].split('|').flatMap(one => open(text.replace(found[0], one))) : [text];
  };
  // при обучении из фразы иногда пропадает слово или добавляется «ну» и «тазы», поэтому и такие вопросы не годятся
  const lessons = new Set(readQuestions('teach').flatMap(({ text }) => open(text)).flatMap(text => {
    const words = wordsOf(text);
    return [words.join(' '), ...(words.length > 3 ? words.map((_, i) => words.filter((word, k) => k !== i).join(' ')) : [])];
  }));
  const bare = text => { const words = wordsOf(text); return [words, words.slice(1), words.slice(0, -1)].filter((list, i) => list.length && (!i || EXTRA.includes(words.at(i === 1 ? 0 : -1))))
    .map(list => list.join(' ')); };
  assert.deepEqual([...readQuestions('exam'), ...readQuestions('exam-talk')].map(({ text }) => text).filter(text => bare(text).some(one => lessons.has(one))), []);
});

test('сеть обучена на нынешних фразах', () => {
  assert.equal(NET.lessons, printOf(readQuestions('teach')), 'Фразы поменялись. Запустите: npm run teach');
});

test('приветствие не мешает вопросу, который идёт за ним', () => {
  const asks = {
    'как дела? есть что проверить?': 'today', 'Привет, Тазы! Сегодня есть какие-то транзакции, которые мне нужно проверить?': 'today',
    'здравствуйте, у меня украли деньги': 'scammed', 'добрый день, сколько всего переводов': 'count', 'привет, как дела у счёта 162': 'about',
    'привет': 'hello', 'Привет, Тазы!': 'hello', 'как дела, Тазы?': 'mood', 'добрый день': 'hello',
  };
  for (const [question, topic] of Object.entries(asks)) assert.equal(reply(question, WORLD).topic, topic, question);
});

test('у каждой темы есть ответ: с файлом, без файла, когда псу всё можно и когда ничего нельзя', () => {
  const nothing = Object.fromEntries(Object.keys(can).map(name => [name, false])), topics = new Set(readQuestions('teach').map(({ topic }) => topic));
  const subjects = [null, { type: 'case', id: 1 }, { type: 'group', id: 1 }, { type: 'account', id: 'ACC0162' }, { type: 'row', id: 'T000755' }];
  const worlds = [
    EMPTY, { ...EMPTY, can: nothing }, { ...WORLD, can: nothing, watching: true, above: true, speaking: true, hide: true, waiting: 2 },
    ...subjects.map(subject => ({ ...WORLD, subject, marked: subject ? [subject] : [] })),
  ];
  for (const topic of topics) {
    const question = QUESTIONS[topic] ?? {
      thanks: 'спасибо', bye: 'пока', other: 'какая завтра погода', sad: 'мне грустно', scared: 'мне страшно', love: 'ты милый', age: 'сколько тебе лет',
      taste: 'что ты любишь', rude: 'отстань', sorry: 'извини', name: 'меня зовут Асель', clock: 'который час', opinion: 'а ты как думаешь',
    }[topic];
    assert.ok(question, `нет вопроса для темы ${topic}`);
    for (const world of worlds) {
      const answer = reply(question, world), whole = JSON.stringify(answer);
      assert.ok(answer.say.length > 5, `${topic}: пустой ответ`);
      assert.doesNotMatch(whole, /undefined|NaN|\[object|null ₸/, `${topic}: ${whole.slice(0, 300)}`);
      assert.doesNotMatch(whole, /https?:/, `${topic}: ссылка в ответе`);
      assert.ok(answer.chips.length <= 3);
    }
  }
});

test('все кнопки и подсказки пёс понимает сам', () => {
  const world = { ...WORLD, subject: { type: 'case', id: 1 }, shown: { items: Array(9).fill({}), count: 5 } };
  for (const [topic, question] of Object.entries(QUESTIONS)) {
    const answer = reply(question, world);
    assert.equal(answer.topic, topic, question);
    for (const chip of answer.chips) assert.ok(!['unsure', 'other', 'missing'].includes(reply(chip, world).topic), `подсказку «${chip}» он не понял`);
  }
});

test('числа в ответах из файла, а не из головы', () => {
  assert.match(said('сколько всего переводов в файле'), /1000 переводов и 205 счетов, вместе 52 570 190 ₸/);
  assert.match(said('покажи опасные переводы'), /102 опасных перевода/);
  assert.match(said('самый крупный перевод'), new RegExp(plain(Math.max(...result.rows.map(row => row.amount)).toLocaleString('ru-RU'))));
  assert.match(said('покажи опасные за ноябрь'), /^Ноябрь: 102 опасных перевода/);
  assert.match(said('что было 24 ноября'), /^24 ноября: \d+ перевод/);
});

test('«объясни этот счёт»: у фактов стоят номера операций, ответ назван черновиком', () => {
  const { say, more, buttons } = reply('Объясни счёт ACC0162', WORLD), { in: [came], out: [sent] } = result.accounts.get('ACC0162');
  assert.match(say, /^Счёт ACC0162: посредник\. Риск 85 из 100/);
  assert.ok(more.some(line => line.includes(`Операции: ${came.id}, ${sent.id}.`)), more.join('\n'));
  assert.ok(more.some(line => /черновик/i.test(line)));
  assert.deepEqual(buttons.map(({ what, id }) => [what, id]), [['explain', 'ACC0162']]);
});

test('понимает номер, сказанный голосом, и помнит, о чём говорили', () => {
  for (const question of ['что за счёт 162', 'расскажи про ACC0162', 'счёт номер 162 опасный?', 'acc 162']) assert.deepEqual(
    reply(question, WORLD).subject, { type: 'account', id: 'ACC0162' }, question
  );
  assert.deepEqual(reply('открой пятое дело', WORLD).now, { what: 'open', type: 'case', id: 5 });
  assert.deepEqual(
    reply('почему он опасный?', { ...WORLD, subject: { type: 'account', id: 'ACC0162' } }).subject, { type: 'account', id: 'ACC0162' }
  );
  assert.equal(reply('что за счёт ACC9999', WORLD).topic, 'missing', 'про чужой счёт честно говорит, что не знает');
});

test('числа словами: браузер не всегда пишет их цифрами', () => {
  const pairs = {
    'счёт сто шестьдесят два': 'счёт 162', 'счёт сто шестьдесят второй': 'счёт 162', 'асс ноль один шесть два': 'асс 0162',
    'двадцать первое дело': '21 дело',
    'дело пять': 'дело 5', 'двадцать четвёртого ноября': '24 ноября', 'больше ста пятидесяти тысяч': 'больше 150 тысяч',
    'за последние три дня': 'за последние 3 дня',
    'почему один кружок красный': 'почему один кружок красный', 'в два часа ночи': 'в два часа ночи',
  };
  for (const [heard, wanted] of Object.entries(pairs)) assert.equal(digits(heard), wanted);
  // «ещё» вместо «счёт»: так это слово слышит браузер
  for (const question of ['Объясни счёт сто шестьдесят два', 'Объясни ещё 162', 'сто шестьдесят два', '162']) assert.deepEqual(
    reply(question, WORLD).subject, { type: 'account', id: 'ACC0162' }, question
  );
  assert.deepEqual(reply('операция семьсот сорок четыре', WORLD).subject, { type: 'row', id: 'T000744' });
  assert.equal(reply('что за счёт пятьсот', WORLD).topic, 'missing', 'в файле 205 счетов');
  assert.equal(reply('звонить в 102?', WORLD).subject, null, '102 это телефон полиции, а не счёт ACC0102');
});

test('вежливые слова и длинная живая речь смысла не меняют', () => {
  assert.equal(reply('Покажи мне, пожалуйста, самые опасные переводы за ноябрь.', WORLD).topic, 'danger');
  assert.equal(reply('Привет. Как дела? Есть ли сегодня опасные переводы?', WORLD).topic, 'today');
});

test('пёс ничего не блокирует и никого не обвиняет', () => {
  for (const question of Object.values(QUESTIONS)) assert.doesNotMatch(
    said(question, { ...WORLD, subject: { type: 'case', id: 1 } }), /виновен|преступник|заблокирую/i, question
  );
  assert.match(said('заблокируй этот счёт'), /только банк/);
});

test('вслух номера и суммы звучат по-человечески', () => {
  assert.equal(aloud('Счёт ACC0162 получил 900\u00A0000\u00A0₸.'), 'Счёт 162 получил 900000 тенге.');
  assert.equal(aloud('ACC0158 → ACC0148'), 'счёт 158 на счёт 148');
  assert.equal(aloud('Перевод T000755 опасный.'), 'Перевод 755 опасный.');
});

test('когда суммы и номера спрятаны, вслух их тоже нет', () => {
  const text = aloud('Начните с дела «Ромб». Там ещё 846\u00A0900\u00A0₸. Позвоните владельцу ACC0217.', { hide: true });
  assert.doesNotMatch(text, /\d/);
  assert.match(text, /показал на экране/);
});

test('слова из условия: посредники, новые счета, средний риск и смурфинг', () => {
  const ask = question => reply(question, WORLD), all = [...result.accounts.values()];
  for (const question of [
    'покажи транзитные счета', 'кто посредники в этом файле', 'кто дропы', 'кто главный посредник', 'сколько посредников', 'транзитные счета',
  ]) {
    const { topic, items } = ask(question);
    assert.equal(topic, 'between', question);
    assert.ok(items.length > 0 && items.every(({ id }) => result.accounts.get(id).role === 'посредник'), question);
  }
  const young = all.filter(({ age }) => age !== null && age < 30);
  assert.ok(young.length > 0);
  for (const question of ['какие счета новые', 'покажи новые счета', 'кто недавно открыл счёт']) {
    assert.equal(ask(question).topic, 'fresh', question);
    assert.deepEqual(ask(question).items.map(({ id }) => id).sort(), young.map(({ id }) => id).sort());
  }
  for (const question of ['средний риск', 'у кого средний риск', 'какие переводы со средним риском']) {
    assert.equal(ask(question).topic, 'middle', question);
    assert.ok(ask(question).items.every(({ score }) => score >= 40 && score < 70), question);
  }
  assert.match(said('что такое смурфинг'), /^Дробление: .+смурфингом/);
  assert.equal(ask('найди смурфинг').topic, 'kinds');
});

test('те же слова, но спросили о другом', () => {
  const asks = {
    'кто такой дроп': 'mule', 'меня сделали дропом': 'mule', 'зачем нужны посредники': 'scheme', 'что такое транзитный счёт': 'scheme',
    'найди общих посредников': 'groups', 'что значит средний риск': 'risk', 'какая средняя сумма перевода': 'count',
    'есть новые переводы': 'today', 'у счёта 162 средний риск': 'about', 'пришли деньги на новый счёт что делать': 'stranger',
  };
  for (const [question, topic] of Object.entries(asks)) assert.equal(reply(question, WORLD).topic, topic, question);
  // правила узнают вопрос по словам, поэтому смотрим, не отбирают ли они чужие вопросы у нейросети
  const own = { between: 'top' }; // раньше «кто посредники» считалось вопросом «кто самый опасный»
  const stolen = [...readQuestions('exam'), ...readQuestions('teach')].filter(({ text }) => !text.includes('{'))
    .filter(({ topic, text }) => { const kind = whichOf(text); return kind && own[kind] !== topic; });
  assert.deepEqual(stolen, []);
});

test('одни и те же деньги считаем один раз, а не на каждом шаге цепочки', () => {
  const chain = result.cases.find(({ kind, amount }) => kind === 'chain' && amount === 476_000);
  assert.ok(total(chain.rows) > 2_000_000);
  assert.equal(moneyIn(chain.rows), 476_000);
  assert.equal(moneyIn(chain.rows.slice(0, 1)), chain.rows[0].amount);
  const plainRow = result.rows.find(row => !row.cases.length);
  assert.equal(moneyIn([plainRow]), plainRow.amount, 'перевод без дела считаем сам по себе');
  const bad = result.rows.filter(row => row.risk.score >= 70);
  assert.ok(said('покажи опасные переводы').includes(plain(money(moneyIn(bad)))));
  assert.ok(moneyIn(bad) <= total(result.cases));
});
