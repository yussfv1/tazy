// Хитрые случаи: время без секунд, лишние переводы рядом со схемой, одни и те же деньги по двум следам, границы
// ночи и города.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explainAccount } from '../src/core/explain.js';
import { resultsCsv } from '../src/core/results.js';
import { pay, study, usualLife } from './help.js';

const plain = text => text.replaceAll('\u00A0', ' ');
const asks = (accounts, id) => explainAccount(accounts.get(id)).questions.map(plain);

test('время без секунд: переводы в одну минуту всё равно складываются в цепочку и в кольцо', () => {
  const chain = [
    pay('2026-11-10 10:00', 'A', 'B', 100_000), pay('2026-11-10 10:00', 'B', 'C', 95_000),
    pay('2026-11-10 10:00', 'C', 'D', 93_000),
  ];
  const { kinds, cases, accounts } = study(chain);
  assert.deepEqual(kinds, ['chain']);
  assert.deepEqual(cases[0].rows, chain);
  assert.match(plain(accounts.get('B').notes[0].text), /меньше чем через минуту отправил дальше 95%/);
  const ring = [
    pay('2026-11-10 10:00', 'A', 'B', 100_000), pay('2026-11-10 10:00', 'B', 'C', 98_000),
    pay('2026-11-10 10:00', 'C', 'A', 97_000),
  ];
  assert.deepEqual(study(ring).kinds, ['ring']);
});

test('после схемы ушёл ещё один перевод: схему это не прячет', () => {
  const income = Array.from({ length: 6 }, (_, i) => pay(`2026-11-10 10:0${i}`, `K${i}`, 'S', 10_000));
  const { kinds, cases } = study([
    ...income, pay('2026-11-10 11:00', 'S', 'X', 58_000), pay('2026-11-10 19:00', 'S', 'друг', 15_000),
  ]);
  assert.deepEqual(kinds, ['collector']);
  assert.match(plain(cases[0].story), /за 5 минут прислали деньги 6 человек.+ Потом 97% ушло дальше/);
  const diamond = [pay('2026-11-10 10:00', 'A', 'B', 100_000),
    pay('2026-11-10 10:10', 'B', 'C', 50_000),
    pay('2026-11-10 10:12', 'B', 'D', 47_000),
    pay('2026-11-10 10:30', 'C', 'E', 49_000), pay('2026-11-10 10:33', 'D', 'E', 46_000),
    pay('2026-11-10 17:00', 'B', 'друг', 12_000)];
  assert.deepEqual(study(diamond).kinds, ['diamond']);
});

test('продавец получил от пятерых и потратил намного больше: на него не лаем', () => {
  const income = Array.from({ length: 5 }, (_, i) => pay(`2026-11-10 10:0${i}`, `K${i}`, 'S', 10_000));
  assert.deepEqual(
    study([...income, pay('2026-11-10 12:00', 'S', 'X', 90_000), pay('2026-11-10 13:00', 'S', 'Y', 45_000)]).kinds,
    []);
});

test('одни деньги не считаем дважды: из двух следов остаётся тот, что быстрее', () => {
  const [slow, quick] = [pay('2026-11-10 10:00', 'A1', 'B', 100_000), pay('2026-11-10 11:40', 'A2', 'B', 100_000)];
  const out = pay('2026-11-10 12:00', 'B', 'C', 95_000);
  assert.deepEqual(study([slow, quick, out]).kinds, []);
  assert.ok(out.risk.score < 70 && slow.risk.score < 40 && quick.risk.score >= 40, `вышло ${out.risk.score}`);
  const { cases } = study([slow, quick, out, pay('2026-11-10 12:10', 'C', 'D', 93_000)]);
  assert.deepEqual(cases.map(item => item.rows[0].from), ['A2']);
});

test('каждый признак небольшой, а вместе риск высокий: такой перевод тоже попадает в дела', () => {
  const life = Array.from({ length: 8 }, (_, i) => pay(`2026-11-0${i + 1} 12:00`, 'B', 'друг', 12_000));
  const { cases, accounts, kinds } = study([
    ...life, pay('2026-11-10 12:00', 'A', 'B', 70_000), pay('2026-11-10 12:30', 'B', 'C', 68_000),
  ]);
  assert.deepEqual(kinds, ['mixed']);
  assert.ok(cases[0].score >= 70 && accounts.get('B').risk.score >= 40);
  assert.match(asks(accounts, 'B')[0], /^Это вы отправили 68 000 ₸/);
});

test('три покупки по 49 990 в магазине: это цена, а не дробление', () => {
  const customers = Array.from(
    { length: 30 },
    (_, i) => pay(`2026-11-${String(2 + i % 10).padStart(2, '0')} 13:${10 + i}`, `K${i}`, 'SHOP', 7000 + i * 100));
  const bought = ['10:00', '12:00', '15:00'].map(time => pay(`2026-11-10 ${time}`, 'A', 'SHOP', 49_990));
  assert.ok(!study([...customers, ...bought]).kinds.includes('split'));
});

test('серия на границе ночи: началась в 05:50, закончилась в 06:05', () => {
  const rows = ['05:50', '05:55', '06:00', '06:05'].map((time, i) => pay(`2026-11-10 ${time}`, 'A', `N${i}`, 60_000));
  assert.deepEqual(study(rows).kinds, ['night']);
});

test('карту видели в трёх местах подряд: странный только город, поэтому риск средний', () => {
  const visit = (time, city, amount, more) => pay(`2026-11-10 ${time}`, 'A', `магазин ${city}`, amount, {
    channel: 'card', city, ...more,
  });
  const rows = [visit('10:00', 'Актобе', 5000), visit('10:30', 'Алматы', 6000), visit('11:00', 'Актобе', 4000)];
  assert.deepEqual(study(rows).kinds, ['teleport']);
  assert.ok(rows.every(row => row.risk.score < 70));
  const cash = [visit('10:00', 'Актобе', 5000), visit('10:30', 'Алматы', 100_000, { channel: 'atm', age: 10 })];
  study(cash);
  assert.ok(
    cash[1].risk.placeOnly && cash[1].risk.score === 69,
    'город, банкомат и новый счёт вместе всё равно дают только средний риск');
  const unknown = rows.map(row => ({ ...row, channel: 'online' }));
  assert.deepEqual(study(unknown).kinds, [], 'про незнакомый канал нельзя сказать, что человек был в этом городе');
});

test('телепорт: вор платит в чужом городе несколько раз подряд, и это одно дело с высоким риском', () => {
  const visit = (time, city, amount) => pay(`2026-11-10 ${time}`, 'A', `K${time}`, amount, { channel: 'card', city });
  const rows = [
    visit('10:00', 'Актобе', 5000), visit('10:20', 'Алматы', 45_000), visit('10:24', 'Алматы', 60_000),
    visit('10:29', 'Алматы', 38_000),
  ];
  const { cases } = study(rows);
  assert.equal(cases.length, 1);
  assert.equal(cases[0].amount, 143_000);
  assert.ok(rows[0].risk.score < 70 && rows.slice(1).every(row => row.risk.score >= 70));
});

test('где деньги: одну часть сняли, остальное ещё на счетах', () => {
  const night = ['B', 'C', 'D', 'E'].map((to, i) => pay(`2026-11-10 02:0${i}`, 'A', to, 60_000, {
    channel: i === 3 ? 'atm' : 'mobile',
  }));
  const { now } = study(night).cases[0];
  assert.equal(now.left, 180_000);
  assert.match(plain(now.text), /^Разошлись по 4 счетам\. Судя по файлу, там ещё 180 000 ₸, а 60 000 ₸ уже ушло/);
  const parts = ['10:00', '12:00', '15:00'].map(time => pay(`2026-11-11 ${time}`, 'A', 'C', 49_900));
  const spent = study([
    ...parts, pay('2026-11-11 13:00', 'C', 'друг', 60_000),
  ]).cases.find(item => item.kind === 'split').now;
  assert.match(plain(spent.text), /89 700 ₸ ещё на счёте C\. Остальное, 60 000 ₸, уже ушло/);
});

test('владельца спрашиваем про его переводы, а не про чужие', () => {
  const { accounts } = study([
    pay('2026-11-10 10:00', 'A', 'B', 100_000), pay('2026-11-10 11:00', 'B', 'C', 98_000),
    pay('2026-11-10 12:00', 'C', 'A', 97_000),
  ]);
  assert.match(asks(accounts, 'B')[0], /^Кому и за что вы отправили 98 000 ₸/);
  const end = study([pay('2026-11-10 10:00', 'A', 'B', 100_000),
    pay('2026-11-10 10:10', 'B', 'C', 50_000),
    pay('2026-11-10 10:12', 'B', 'D', 47_000),
    pay('2026-11-10 10:30', 'C', 'E', 49_000), pay('2026-11-10 10:33', 'D', 'E', 46_000)]).accounts;
  assert.deepEqual(asks(end, 'E'), [
    'Вам пришло 2 перевода, вместе 95 000 ₸. От кого и за что?',
    'Пользуется ли вашей картой или приложением кто-то ещё?',
  ]);
});

test('второй раз «раньше таких сумм не отправлял» не говорим', () => {
  const { cases } = study([
    ...usualLife('A'), pay('2026-11-10 12:00', 'A', 'B', 500_000), pay('2026-11-20 12:00', 'A', 'C', 500_000),
  ]);
  const [first, second] = cases.filter(item => item.kind === 'amount').sort((a, b) => a.start - b.start);
  assert.match(first.story, /Раньше он таких сумм не отправлял/);
  assert.match(second.story, /Обычно он отправляет намного меньше/);
});

test('счёт с номером «constructor» и запятая в номере операции ничего не ломают', () => {
  const rows = ['10:00', '10:10', '10:20'].map((time, i) => pay(`2026-11-10 ${time}`,
    ['A', 'constructor', 'C'][i],
    ['constructor', 'C', 'D'][i],
    100_000 - i * 2000));
  assert.equal(study(rows).cases[0].roles.constructor, 'посредник');
  rows[0].id = 'T1,"x"';
  assert.match(resultsCsv(rows), /^"T1,""x""",\d+$/m);
});

test('возраст счетов в файле не указан: зарплату всё равно узнаём', () => {
  const workers = Array.from(
    { length: 12 },
    (_, i) =>
      pay(`2026-11-10 10:${String(i + 10)}`, 'ТОО', `W${i}`, 120_000 + i * 9000, { channel: 'web', age: null }));
  const { rows, kinds } = study(workers);
  assert.deepEqual(kinds, []);
  assert.ok(rows.every(row => row.risk.alibi === 'salary'));
});

test('стая: четыре счёта почти одновременно платят одним и тем же людям', () => {
  const rows = ['P1', 'P2', 'P3', 'P4'].flatMap((from, i) => ['X', 'Y', 'Z'].map((to, k) => pay(
    `2026-11-10 12:${i}${k * 3}`,
    from,
    to,
    60_000 + k * 7000 - i * 300)));
  const { kinds, cases, accounts } = study(rows);
  assert.deepEqual(kinds, ['pack']);
  assert.ok(rows.every(row => row.risk.score >= 70));
  assert.match(plain(cases[0].story), /^4 счёта за 36 минут заплатили одним и тем же 3 людям/);
  assert.ok(accounts.get('P1').risk.score >= 70 && accounts.get('X').risk.score < 70, 'получатель мог ничего не знать');
  const friends = ['P1', 'P2'].flatMap(from => ['X', 'Y', 'Z'].map(to => pay('2026-11-10 12:00', from, to, 60_000)));
  assert.ok(!study(friends).kinds.includes('pack'), 'двое друзей это ещё не стая');
});

test('касса взаимопомощи: друзья по очереди скидываются друг другу, это не стая', () => {
  const people = ['F1', 'F2', 'F3', 'F4', 'F5'];
  const rounds = (name, time) => people.slice(0, 4).flatMap((lucky, round) => people.filter(friend => friend !== lucky)
    .map((friend, i) => pay(`2026-11-${time(round)}:${10 + i * 9}`, friend, name(lucky), 40_000)));
  const weekly = round => `${10 + round * 5} 19`, evening = round => `10 ${16 + round}`;
  assert.deepEqual(study(rounds(lucky => lucky, weekly)).kinds, []);
  assert.deepEqual(study(rounds(lucky => `чужой ${lucky}`, evening)).kinds, ['pack'], 'те же люди платят чужим');
});

test('под копирку: на пяти картах подряд проверили, проходят ли платежи', () => {
  const card = { channel: 'card' }, tests = ['C1', 'C2', 'C3', 'C4', 'C5'].flatMap((from, i) => [
    pay(`2026-11-10 03:1${i}`, from, 'КАССА', 40, card), pay(`2026-11-10 03:1${i + 1}`, from, 'КАССА', 500, card)]);
  const { kinds, cases, accounts } = study(tests);
  assert.deepEqual(kinds, ['copy']);
  assert.ok(tests.every(row => row.risk.score >= 70));
  assert.match(plain(cases[0].story),
    /^С 5 карт за 5 минут заплатили в одном месте одно и то же: сначала 40 ₸, потом 500 ₸/);
  assert.ok(accounts.get('C1').risk.score < 70 && accounts.get('C1').victim, 'хозяин карты сам пострадал');
  const lunch = tests.map((row, i) => ({ ...row, amount: row.amount + i }));
  assert.deepEqual(study(lunch).kinds, [], 'суммы разные: просто очередь в кассу');
});

test('под копирку: троих в разные дни вели по одной и той же растущей предоплате', () => {
  const script = [['X', 4900], ['Y', 15_000], ['Z', 48_000], ['X', 120_000]];
  const victims = ['V1', 'V2', 'V3'].flatMap((from, i) => script.map(([to, amount], step) => pay(
    `2026-11-${10 + i * 4} ${10 + step * 3}:00`,
    from,
    to,
    amount)));
  const { kinds, cases } = study(victims);
  assert.deepEqual(kinds, ['copy']);
  assert.equal(cases[0].rows.length, 12, 'четыре шага это одно дело, а не два');
  assert.match(plain(cases[0].story), /сначала 4\s900 ₸, потом 15\s000 ₸, потом 48\s000 ₸, потом 120\s000 ₸/);
  const fees = victims.map(row => ({ ...row, amount: 15_000 }));
  assert.deepEqual(study(fees).kinds, [], 'одинаковые взносы не растут');
});

test('наживка: раздал понемногу, а вернули в разы больше', () => {
  const people = ['V1', 'V2', 'V3', 'V4'];
  const given = people.map((to, i) => pay(`2026-11-10 10:0${i}`, 'H', to, 5000, { age: 8 }));
  const back = people.map((from, i) => pay(`2026-11-10 13:1${i}`, from, 'H', 70_000 + i * 1000));
  const gone = pay('2026-11-10 14:00', 'H', 'Z', 270_000, { age: 8 });
  const { kinds, cases, accounts } = study([...given, ...back, gone]);
  assert.deepEqual(kinds, ['bait']);
  assert.ok([...given, ...back, gone].every(row => row.risk.score >= 70));
  assert.match(plain(cases[0].story), /Счёт H раздал 20 000 ₸, а 4 человека вернули ему 286 000 ₸/);
  assert.ok(accounts.get('H').risk.score >= 70 && accounts.get('V1').victim, 'тот, кто заплатил, сам пострадал');
});

test('быстрый сборщик: двое прислали, и деньги тут же ушли дальше', () => {
  const rows = [
    pay('2026-11-10 10:00', 'V1', 'H', 150_000), pay('2026-11-10 10:20', 'V2', 'H', 180_000),
    pay('2026-11-10 10:50', 'H', 'Z', 322_000),
  ];
  assert.deepEqual(study(rows).kinds, ['collector']);
  const later = [...rows.slice(0, 2), pay('2026-11-10 20:00', 'H', 'Z', 322_000)];
  assert.ok(!study(later).kinds.includes('collector'), 'деньги полежали: двух человек для дела мало');
});

test('ромб без начала: счёт сразу разослал части, и все они пришли к одному', () => {
  const parts = [1, 2, 3].flatMap(i => [
    pay(`2026-11-10 10:0${i}`, 'A', `M${i}`, 100_000), pay(`2026-11-10 10:4${i}`, `M${i}`, 'Z', 96_000),
  ]);
  const { kinds, cases } = study(parts);
  assert.deepEqual(kinds, ['diamond']);
  assert.equal(cases[0].amount, 300_000);
});

test('деньги под видом зарплаты: люди тут же передали их одному и тому же человеку', () => {
  const parts = Array.from({ length: 9 }, (_, i) => [
    pay(`2026-11-10 10:0${i}`, 'ТОО', `W${i}`, 200_000, { age: 2000 }),
    pay(`2026-11-10 11:0${i}`, `W${i}`, 'Z', 190_000),
  ]).flat();
  const { rows } = study(parts);
  assert.ok(rows.every(row => row.risk.alibi === null && row.risk.score >= 70));
});

test('аренда: хозяину крупно платят трое, и деньги остаются у него, поэтому риск только средний', () => {
  const life = ['T1', 'T2', 'T3'].flatMap(id => usualLife(id));
  const rent = ['T1', 'T2', 'T3'].map((from, i) => pay(`2026-11-1${i} 12:00`, from, 'L', 150_000));
  study([...life, ...rent]);
  assert.ok(rent.every(row => row.risk.score >= 40 && row.risk.score < 70), rent.map(row => row.risk.score).join(' '));
  assert.match(rent[0].risk.reasons.map(reason => reason.text).join(' '), /похоже на аренду/);
});

test('сбор на подарок: купили его в магазине, и это не «деньги ушли дальше»', () => {
  const shop = Array.from({ length: 10 }, (_, i) => pay(`2026-11-0${1 + i % 8} 15:0${i}`, `K${i}`, 'магазин', 4000));
  const gift = Array.from({ length: 7 }, (_, i) => pay(`2026-11-10 10:0${i}`, `G${i}`, 'H', 5000));
  const { kinds } = study([...shop, ...gift, pay('2026-11-10 15:00', 'H', 'магазин', 34_000)]);
  assert.deepEqual(kinds, []);
});

test('пирамида: первым платят деньгами следующих, а возврат долга с процентами это не она', () => {
  const rows = [
    pay('2026-11-10 10:00', 'V1', 'H', 50_000), pay('2026-11-11 10:00', 'V2', 'H', 62_000),
    pay('2026-11-11 10:20', 'H', 'V1', 60_000),
    pay('2026-11-12 10:00', 'V3', 'H', 76_000), pay('2026-11-12 10:20', 'H', 'V2', 74_000),
    pay('2026-11-13 10:00', 'V4', 'H', 93_000), pay('2026-11-13 10:20', 'H', 'V3', 91_000),
  ];
  const { kinds, cases, accounts } = study(rows);
  assert.deepEqual(kinds, ['pyramid']);
  assert.ok(rows.every(row => row.risk.score >= 70));
  assert.match(plain(cases[0].story), /принесли 281 000 ₸, а 3 человека получили обратно с прибылью 225 000 ₸/);
  assert.ok(accounts.get('H').risk.score >= 70 && accounts.get('V4').victim, 'последний вкладчик сам пострадал');
  const debts = ['D1', 'D2', 'D3'].flatMap((id, i) => [
    pay(`2026-11-1${i} 10:00`, id, 'K', 50_000), pay(`2026-11-1${i} 18:00`, 'K', id, 55_000),
  ]);
  assert.ok(!study(debts).kinds.includes('pyramid'), 'чужих денег перед возвратом не было');
});

test('цепочка с ветками: деньги разошлись и обратно не сошлись', () => {
  const rows = [1, 2, 3].flatMap(i => [
    pay(`2026-11-10 10:0${i}`, 'A', `M${i}`, 400_000), pay(`2026-11-10 10:3${i}`, `M${i}`, `X${i}`, 200_000),
    pay(`2026-11-10 10:5${i}`, `M${i}`, `Y${i}`, 185_000),
  ]);
  const { kinds, cases } = study(rows);
  assert.deepEqual(kinds, ['chain']);
  assert.equal(cases[0].rows.length, 9);
  assert.match(plain(cases[0].story), /^1 200 000 ₸ за 52 минуты разошлись на 3 части и прошли через 3 счёта/);
});

test('залп: четверо друг за другом прислали крупные суммы, хотя деньги ещё не ушли', () => {
  const life = Array.from(
    { length: 30 },
    (_, i) => pay(`2026-11-0${1 + i % 8} 12:0${i % 10}`, `L${i}`, `L${i + 1}`, 9000));
  const shots = [1, 2, 3, 4].map(i => pay(`2026-11-10 10:0${i * 2}`, `P${i}`, 'H', 200_000 + i * 15_000));
  const { cases } = study([...life, ...shots]), item = cases.find(({ kind }) => kind === 'collector');
  assert.equal(item.rows.length, 4);
  assert.match(plain(item.story), /прислали деньги 4 человека, всего 950 000 ₸\. Такие суммы в этом файле редкость/);
});

test('вслед за крупным переводом туда же ушло ещё: это одно дело', () => {
  const rows = [
    ...usualLife('A'), pay('2026-11-20 14:00', 'A', 'Z', 600_000), pay('2026-11-20 14:04', 'A', 'Z', 40_000),
    pay('2026-11-20 14:09', 'A', 'Z', 25_000),
  ];
  const { cases } = study(rows);
  assert.equal(cases.length, 1);
  assert.equal(cases[0].amount, 665_000);
  assert.ok(rows.slice(-3).every(row => row.risk.score >= 70));
});

test('в одной зарплате одному человеку заплатили четыре раза: это уже не зарплата', () => {
  const staff = Array.from(
    { length: 10 },
    (_, i) => pay(`2026-11-10 10:${10 + i}`, 'ТОО', `W${i}`, 200_000 + i * 1000, { age: 2000 }));
  const extra = Array.from(
    { length: 4 },
    (_, i) => pay(`2026-11-10 10:${30 + i}`, 'ТОО', 'G', 210_000 + i * 3000, { age: 2000 }));
  study([...staff, ...extra]);
  assert.ok(staff.every(row => row.risk.alibi === 'salary' && row.risk.score < 40));
  assert.ok(
    extra.every(row => row.risk.alibi === null && row.risk.score >= 40),
    extra.map(row => row.risk.score).join(' '));
});
