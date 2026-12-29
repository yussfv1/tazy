// Числа в текстах для жюри совпадают с тем, что считает пёс.
// Поменяли «мозг», и тест назовёт файл и строку, которую надо поправить.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { decodeFile } from '../src/core/table.js';
import { NOSE } from '../src/core/nose.js';
import { FINDS, nameOf } from '../src/core/signs/index.js';
import { day, money, plural, times, transfers } from '../src/core/words.js';
import { findWallets } from '../src/crypto/match.js';
import { readCoins } from '../src/crypto/read.js';
import { ABOUT_APP } from '../src/mind/about-app.js';
import { unpack } from '../src/mind/net.js';
import { reply } from '../src/mind/reply.js';
import { NET } from '../src/mind/weights.js';
import { checkTown } from '../src/fox/check.js';
import { simpleRules } from '../src/fox/rivals.js';
import { checkPlain, checkTowns } from '../tools/check.mjs';
import { addMonths, liveMonth, middle } from '../tools/duty.mjs';
import { EXAMS, runExam } from '../tools/exam.mjs';
import { SHIFTS } from '../tools/limits.mjs';
import { exam, readQuestions } from '../tools/teach.mjs';

const file = path => new URL(`../${path}`, import.meta.url);
const plain = text => String(text).replace(/[\u00A0\u202F]/g, ' ');
const textOf = path => plain(readFileSync(file(path), 'utf8'));
const has = (path, text) => assert.ok(textOf(path).includes(plain(text)),
  `${path}: теперь должно быть «${plain(text)}»`);
const hasLine = (path, start, end) => assert.ok(
  textOf(path).split(/\r?\n/).some(row => row.startsWith(plain(start)) && row.endsWith(plain(end))),
  `${path}: нет строки «${plain(start)} … ${plain(end)}»`);
const line = (...cells) => `| ${cells.join(' | ')} |`;
const percent = share => `${(share * 100).toFixed(1).replace('.', ',')}%`;

const read = () => readTransactions(decodeFile(readFileSync(file('data/transactions.csv')))).rows;
const result = analyze(read()), { rows, cases, groups, summary } = result;
const usual = checkTowns(60), careful = checkTowns(60, { hard: true });
const score = id => rows.find(row => row.id === id).risk.score;

test('docs/data.md: все дела с теми же оценками и суммами', () => {
  assert.equal(cases.length, 27);
  for (const item of cases)
    has('docs/data.md', line(item.number, item.score, item.title, item.when, money(item.amount)));
});

test('таблица схем в docs/data.md и docs/pdf.md', () => {
  for (const kind of new Set(cases.map(item => item.kind))) {
    const same = cases.filter(item => item.kind === kind);
    const count = same.reduce((sum, item) => sum + item.rows.length, 0);
    for (const path of ['docs/data.md', 'docs/pdf.md']) has(path, line(nameOf(kind), same.length, count));
  }
  for (const path of ['docs/data.md', 'docs/pdf.md']) has(path, `тревог ${summary.suspicious}`);
});

test('примеры операций в docs/pdf.md', () => {
  has('docs/pdf.md', `у T000744 оценка ${score('T000744')}`);
  for (const [id, city] of [['T000178', 'Актобе'], ['T000181', 'Алматы']]) {
    const row = rows.find(item => item.id === id);
    for (const cells of [[row.to], [row.from, row.to]])
      has(cells.length > 1 ? 'docs/data.md' : 'docs/pdf.md', line(id, ...cells, money(row.amount), city, score(id)));
  }
});

test('docs/pdf.md: веса, которые мы объясняем', () => {
  has('docs/pdf.md', `это целая схема, у них ${NOSE.ring.weight}`);
  assert.deepEqual([NOSE.chain.weight, NOSE.split.weight], [NOSE.ring.weight, NOSE.ring.weight]);
  has('docs/pdf.md', `Скачок суммы бывает и у честных, у него ${NOSE.amount.weight}. У телепорта ${NOSE.teleport.weight}:`);
  has('docs/pdf.md', `Мелкие странности, ${NOSE.small.newAccount}–${NOSE.small.firstTime},`);
  has('docs/pdf.md', `сильные веса на ${SHIFTS[1]} вверх и вниз`);
});

test('docs/pdf.md: пример группы', () => {
  const { cases: linked } = groups.find(({ shared }) => shared.some(({ id }) => id === 'ACC0188'));
  assert.deepEqual(linked.map(item => item.kind), ['night', 'ring']);
  has('docs/pdf.md', `ACC0188 есть и в ночной серии ${day(linked[0].start)}, и в кольце ${day(linked[1].start)}`);
});

test('docs/data.md: группы', () => {
  for (const { shared: [{ id }], cases: linked, amount } of groups)
    hasLine('docs/data.md', `| ${id} | ${linked.map(item => item.number).join(' и ')}, `, ` | ${money(amount)} |`);
});

test('живой месяц в docs/data.md и docs/pdf.md', () => {
  const month = liveMonth(read());
  const { barks, extra, chains, left, misses } = addMonths([month]);
  const quiet = new Set(cases.flatMap(item => item.rows.map(row => row.id)));
  assert.deepEqual([extra, left.length], [1, chains]); // зря один раз, а на все цепочки залаял с первого перевода
  has('docs/data.md', `он залаял ${times(barks)}`);
  has('docs/data.md', `на перевод ${[...month.barks.keys()].find(id => !quiet.has(id))}`);
  has('docs/data.md', `До последнего оставалось от ${left[0]} до ${left.at(-1)} минут`);
  has('docs/data.md',
    `${times(misses.length)} предсказал, когда деньги уйдут дальше. Обычно ошибался на ${middle(misses)} минут, сильнее всего на ${misses.at(-1)}`);
  has('docs/pdf.md', `за ${left[0]}–${left.at(-1)} минуты до последнего`);
});

test('кошельки в docs/data.md и docs/pdf.md', () => {
  const coins = readCoins(readFileSync(file('data/crypto.csv'), 'utf8')).rows;
  const wallets = findWallets(result, coins);
  const { real, said, right, coins: sent, exact } = usual.coins;
  has('docs/data.md',
    `${transfers(coins.length)} на ${plural(new Set(coins.map(coin => coin.wallet)).size, 'кошелёк', 'кошелька', 'кошельков')}`);
  for (const { id, amount } of wallets) hasLine('docs/data.md', `| ${id} | `, ` | ${money(amount)} |`);
  has('docs/pdf.md', `пёс ${times(wallets[0].tries)} сдвинул эти переводы`);
  for (const path of ['docs/data.md', 'docs/pdf.md']) {
    has(path, `верно назвал ${plural(right, 'связь', 'связи', 'связей')}`);
    has(path, `из ${real} и ${times(said - right)} ошибся`);
  }
  has('docs/pdf.md', `назвал точно в ${percent(exact / sent)} случаев`);
});

test('docs/video.md: кадры идут подряд и вместе короче трёх минут', () => {
  const frames = [
    ...textOf('docs/video.md').matchAll(/^\| \d+ \| .+ \| (\d):(\d\d)–(\d):(\d\d) \| (\d+) \|$/gm)
  ].map(([, ...numbers]) => numbers.map(Number));
  let end = 0;
  for (const [m1, s1, m2, s2, long] of frames) {
    assert.deepEqual([m1 * 60 + s1, m2 * 60 + s2], [end, end + long]);
    end += long;
  }
  assert.ok(frames.length > 5 && end < 180, `видео длится ${end} секунд`);
});

test('docs/video.md: слова каждого кадра успеваем сказать спокойно', () => {
  for (const part of textOf('docs/video.md').split(/^## Кадр /m).slice(1)) {
    const [, number, m1, s1, m2, s2] = /^(\d+)\..*?(\d):(\d\d)–(\d):(\d\d)/.exec(part).map(Number);
    const seconds = m2 * 60 + s2 - m1 * 60 - s1;
    const spoken = part.split('\n').filter(row => row.startsWith('**Говорим:**'))
      .flatMap(row => row.match(/[\p{L}\d]+/gu)).length - 1;
    assert.ok(spoken / seconds < 1.65, `кадр ${number}: ${spoken} слов за ${seconds} секунд`);
  }
});

test('docs/video.md: числа, которые говорим в кадре про точность, такие же, как на экране', () => {
  assert.equal(Math.floor(careful.rivals.find(({ id }) => id === 'any').extra / 1000), 9);
  has('docs/video.md', 'зря лают девять тысяч раз');
  const spoken = { 8: 'восьми', 9: 'девяти' }; // перед проверкой на 60 городах включены «Осторожные»
  has('docs/video.md', `находит в ${spoken[Math.floor(careful.recall * 10)]} случаях из десяти`);
});

test('без телепорта у обоих платежей оценка была бы 0', () => {
  for (const [gone, left] of [['T000178', 'T000181'], ['T000181', 'T000178']]) {
    assert.equal(analyze(read().filter(row => row.id !== gone)).rows.find(row => row.id === left).risk.score, 0);
  }
  has('docs/pdf.md', 'Без телепорта у обеих операций оценка была бы 0');
  has('docs/video.md', 'без телепорта оценка была бы ноль');
});

const checkLine = (name, { recall, precision, extra }) => has('docs/pdf.md',
  line(name, percent(recall), percent(precision), extra));

test('docs/pdf.md: проверка на 60 городах и сравнение с простыми способами', () => {
  checkLine('60 городов, обычные мошенники', usual);
  checkLine('60 городов, осторожные мошенники', careful);
  const rival = id => usual.rivals.find(item => item.id === id);
  checkLine('Те же города, шесть простых правил из условия', rival('any'));
  checkLine('Те же города, машинное обучение (лес изоляции)', rival('forest'));
});

test('README.md: сколько пёс находит, если в таблице только обязательные колонки', () => {
  const { recall, extra } = checkPlain(60);
  assert.equal(extra, usual.extra, 'в тексте сказано «столько же»');
  has('README.md', `пёс нашёл ${percent(recall)} подозрительных переводов вместо ${percent(usual.recall)}, `
    + `а ложных тревог было столько же, ${extra}`);
});

const noPython = spawnSync('python3', ['--version']).status !== 0 && 'нет Python 3';
test('экзамены чужого автора в docs/pdf.md, tests/exam/README.md и README.md', { skip: noPython }, () => {
  let last;
  for (const [i, name] of Object.keys(EXAMS).entries()) {
    last = runExam(name);
    for (const path of ['docs/pdf.md', 'tests/exam/README.md'])
      hasLine(path, `| ${i + 1} | `, ` | ${percent(last.recall)} | ${percent(last.precision)} |`);
  }
  has('README.md', `на других файлах того же экзамена он находит ${percent(last.recall)}`);
});

test('docs/pdf.md: телепорт простые правила не видят совсем', () => {
  const fired = simpleRules(rows);
  const inJump = new Set(cases.filter(item => item.kind === 'teleport').flatMap(item => item.rows));
  assert.ok(rows.every((row, i) => !inJump.has(row) || fired[i] === 0));
  has('docs/pdf.md', 'простые правила из условия не заметили в них ничего');
  has('docs/data.md', `подняли бы ${plural(fired.filter(Boolean).length, 'тревогу', 'тревоги', 'тревог')}, и половина`);
  const extra = rows.filter((row, i) => fired[i] && row.risk.score < 70).length;
  assert.ok(Math.abs(extra / fired.filter(Boolean).length - 0.5) < 0.03, `зря ${extra}`);
});

test('docs/pdf.md: где пёс ошибается', () => {
  // примеры, которые жюри может открыть само: «Точность», поле «Город №»
  const { extra: [bought] } = checkTown(5023), { extra: crowd } = checkTown(5053), { missed: [jump] } = checkTown(5042);
  assert.equal(bought.kind, 'покупка');
  const [, usualSum] = bought.row.risk.reasons[0].text.match(/вместо (.+)$/);
  has('docs/pdf.md', `город 5023.** Человек обычно платит около ${usualSum}, а тут ${money(bought.row.amount)} незнакомому`);
  has('docs/pdf.md', `Обмана нет, а риск ${bought.row.risk.score}`);
  has('src/ui/rules-screen.js', `Там честная покупка на ${money(bought.row.amount)} получила ${bought.row.risk.score}`);
  const pool = crowd.find(({ row }) => row.risk.reasons[0].text.includes('прислали')).row.risk;
  const [, many, wait, share] = pool.reasons[0].text.match(/прислали (\d+)\D+(\d+)\D+(\d+)%/);
  has('docs/pdf.md', `город 5053.** ${many} человек прислали деньги за ${wait} часа, и ${share}% ушло дальше. Риск ${pool.score}`);
  const [, from, to, , road] = plain(jump.row.risk.reasons[0].text).match(/^(\S+) → (\S+): (.+) за (\d+ минут)/);
  has('docs/pdf.md', `город 5042.** ${from} и ${to} за ${road}. Других странностей нет, поэтому риск ${jump.row.risk.score}`);
  has('docs/pdf.md',
    `из ${plural(usual.extra, 'ложной тревоги', 'ложных тревог', 'ложных тревог')} ${usual.traps['обычный перевод']} пришлись на обычные переводы`);
  has('docs/pdf.md',
    `нашёл ${plural(careful.kinds['цепочка'].found, 'перевод', 'перевода', 'переводов')} из цепочек, а было ${careful.kinds['цепочка'].all}`);
  has('docs/pdf.md', `с T000927 в файле организаторов: ${money(rows.find(row => row.id === 'T000927').amount)}, риск ${score('T000927')}`);
});

test('число признаков в текстах', () => {
  const words = { 18: 'восемнадцат', 12: 'двенадцат' };
  const all = words[FINDS.length];
  const own = words[FINDS.filter(sign => sign.own).length];
  assert.ok(all && own, `признаков ${FINDS.length}: поправьте слова в этом тесте и в текстах`);
  has('README.md', `${all}ь признаков, ${own}ь наших`);
  has('docs/pdf.md', `${all}и признакам. Двенадцать из них придумали мы`);
  has('docs/video.md', `«${own[0].toUpperCase()}${own.slice(1)}ь признаков мы придумали сами`);
  for (const sign of FINDS) {
    if (!sign.own) continue;
    has('docs/pdf.md', `| ${sign.name}, **наш** | `);
    has('docs/idea.md', `| ${sign.name} | `);
  }
});

test('нейросеть: размер и экзамен', () => {
  const { all, right } = exam(unpack(NET), readQuestions('exam'));
  const size = Math.round(textOf('src/mind/weights.js').length / 1024);
  for (const path of ['README.md', 'docs/pdf.md']) {
    has(path, `${size} КБ`);
    has(path, String(all));
    has(path, String(right));
  }
  const talk = exam(unpack(NET), readQuestions('exam-talk'));
  has('README.md', `Из ${talk.all} таких фраз сеть поняла ${talk.right}`);
  // вместе с правилами: сколько вопросов пёс понял сразу и сколько раз переспросил
  const world = {
    result, crypto: null, now: 0, subject: null, marked: [], shown: null, limit: 70, eyes: '',
    can: { watch: true, above: true, hear: true, speak: true },
  };
  const topics = readQuestions('exam').map(({ topic, text }) => ({ topic, got: reply(text, world).topic }));
  has('README.md', `на ${topics.filter(({ topic, got }) => got === topic).length} из них сразу отвечает по теме, а в ${topics.filter(({ got }) => got === 'unsure').length} случаях`);
});

test('чат называет ту же точность, что и тексты', () => {
  const { say } = ABOUT_APP.accuracy({});
  assert.ok(plain(say).includes(`нашёл ${percent(usual.recall)} спрятанных переводов, а зря залаял ${plain(times(usual.extra))}`), say);
});

test('README.md: последняя проверка', () => {
  has('README.md',
    `нашёл ${percent(usual.recall)} подозрительных переводов, ложных тревог ${usual.extra} на ${Math.round(usual.count / 1000)} тысяч`);
  has('README.md', `находит в ${percent(careful.recall)} случаев`);
});
