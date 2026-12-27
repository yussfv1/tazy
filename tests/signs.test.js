// Каждый признак на маленьком понятном примере: что пёс должен заметить и на что лаять нельзя.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { pay, study, usualLife } from './help.js';

const alarm = rows => rows.every(row => row.risk.score >= 70);
const medium = rows => rows.every(row => row.risk.level.id === 'medium');
const calm = rows => rows.every(row => row.risk.level.id === 'low');

test('цепочка: деньги прошли через три счёта за час', () => {
  const path = [
    pay('2026-11-10 12:00', 'A', 'B', 400_000),
    pay('2026-11-10 12:20', 'B', 'C', 390_000),
    pay('2026-11-10 12:50', 'C', 'D', 380_000, { channel: 'atm' }),
  ];
  const { kinds, accounts } = study([...usualLife('A'), ...path]);
  assert.deepEqual(kinds, ['chain']);
  assert.ok(alarm(path));
  assert.equal(accounts.get('B').role, 'посредник');
  assert.ok(accounts.get('A').risk.score < 70, 'первый в цепочке мог сам пострадать, высокий риск ему не ставим');
});

test('деньги полежали два дня: это уже не цепочка', () => {
  const rows = [
    pay('2026-11-10 12:00', 'A', 'B', 90_000), pay('2026-11-12 12:20', 'B', 'C', 88_000),
    pay('2026-11-14 12:50', 'C', 'D', 86_000),
  ];
  assert.deepEqual(study(rows).kinds, []);
});

test('цепочка из небольших сумм, деньги лежали по полдня', () => {
  const path = [
    pay('2026-11-10 08:00', 'A', 'B', 25_000), pay('2026-11-10 18:30', 'B', 'C', 24_000),
    pay('2026-11-11 05:30', 'C', 'D', 23_000),
  ];
  const { kinds, cases } = study(path);
  assert.deepEqual(kinds, ['chain']);
  assert.ok(alarm(path));
  assert.match(cases[0].story,
    /Дольше всего они пролежали на одном счёте 11.часов/,
    'не говорим, что деньги не задержались');
});

test('пришли и ушли один раз: за час это средний риск, за полдня обычное дело', () => {
  const quick = [pay('2026-11-10 12:00', 'A', 'B', 90_000), pay('2026-11-10 13:00', 'B', 'C', 88_000)];
  assert.deepEqual(study(quick).kinds, []);
  assert.ok(medium(quick));
  const slow = [pay('2026-11-10 08:00', 'A', 'B', 90_000), pay('2026-11-10 18:00', 'B', 'C', 88_000)];
  study(slow);
  assert.ok(slow.every(row => row.risk.score < 40));
});

test('ромб: сумму разделили и снова собрали', () => {
  const path = [
    pay('2026-11-10 12:00', 'A', 'B', 900_000),
    pay('2026-11-10 12:10', 'B', 'C1', 440_000), pay('2026-11-10 12:12', 'B', 'C2', 430_000),
    pay('2026-11-10 12:30', 'C1', 'D', 430_000), pay('2026-11-10 12:35', 'C2', 'D', 420_000),
  ];
  const { kinds } = study([...usualLife('A'), ...path]);
  assert.deepEqual(kinds, ['diamond']);
  assert.ok(alarm(path));
});

test('сумму разделили, но не собрали: это не ромб', () => {
  const parts = [pay('2026-11-10 12:10', 'B', 'C1', 440_000), pay('2026-11-10 12:12', 'B', 'C2', 430_000)];
  const path = [pay('2026-11-10 12:00', 'A', 'B', 900_000), ...parts];
  assert.ok(!study(path).kinds.includes('diamond'));
  assert.ok(path.every(row => row.risk.reasons.every(({ text }) => !text.includes('собрали'))));
  const longer = [...path, pay('2026-11-10 12:40', 'C1', 'D', 430_000)];
  assert.ok(study(longer).kinds.includes('chain'), 'одна часть пошла дальше: это цепочка');
});

test('кольцо: деньги вернулись к началу', () => {
  const path = [
    pay('2026-11-10 10:00', 'A', 'B', 200_000), pay('2026-11-10 15:00', 'B', 'C', 198_000),
    pay('2026-11-11 09:00', 'C', 'A', 196_000),
  ];
  assert.deepEqual(study(path).kinds, ['ring']);
  assert.ok(alarm(path));
});

test('дробление: четыре раза чуть меньше круглой суммы', () => {
  for (const amount of [49_900, 149_900, 690_000]) {
    const path = ['10:00', '10:40', '11:30', '12:10'].map(time => pay(`2026-11-10 ${time}`, 'A', 'B', amount));
    assert.deepEqual(study(path).kinds, ['split']);
    assert.ok(alarm(path));
  }
});

test('дробление на разных людей: порог у всех частей один и тот же', () => {
  const send = amounts => amounts.map((amount, i) => pay(`2026-11-10 1${i}:00`, 'A', `R${i}`, amount));
  const same = send([99_900, 98_500, 97_000, 99_000]);
  const { kinds, accounts } = study([...usualLife('A', 60_000), ...same]);
  assert.deepEqual(kinds, ['split']);
  assert.ok(alarm(same));
  assert.ok(accounts.get('R1').risk.score < 70, 'кто получил часть суммы, может ничего не знать');
  assert.deepEqual(study([...usualLife('A', 60_000), ...send([99_900, 49_900, 199_000])]).kinds, []);
});

test('три покупки по 99 990 в магазинах: это просто цена', () => {
  const shops = ['S1', 'S2', 'S3'], customers = shops.flatMap(shop => Array.from({ length: 12 }, (_, i) =>
    pay(`2026-11-${10 + i % 9} 13:${10 + i}`, `${shop}K${i}`, shop, 7000 + i * 100)));
  const rows = shops.map((shop, i) => pay(`2026-11-12 1${i}:00`, 'A', shop, 99_990));
  assert.deepEqual(study([...customers, ...usualLife('A', 60_000), ...rows]).kinds, []);
});

test('сборщик: семь человек прислали, и всё ушло дальше', () => {
  const income = [1, 2, 3, 4, 5, 6, 7].map(i => pay(`2026-11-10 1${i}:00`, `P${i}`, 'H', 20_000 + i * 1500));
  const path = [...income, pay('2026-11-10 19:00', 'H', 'Z', 170_000)];
  const { kinds, accounts } = study(path);
  assert.deepEqual(kinds, ['collector']);
  assert.ok(alarm(path));
  assert.equal(accounts.get('P1').risk.level.id, 'medium', 'тот, кто прислал деньги сборщику, скорее сам пострадал');
});

test('сборщик не спешит: деньги собирал трое суток', () => {
  const times = ['09 10:00', '10 02:00', '10 18:00', '11 09:00', '11 20:00', '12 05:00'];
  const income = times.map((time, i) => pay(`2026-11-${time}`, `P${i}`, 'H', 20_000 + i * 1500));
  assert.deepEqual(study([...income, pay('2026-11-12 09:00', 'H', 'Z', 130_000)]).kinds, ['collector']);
});

test('сбор на подарок: суммы одинаковые, деньги остались', () => {
  const income = [1, 2, 3, 4, 5, 6, 7].map(i => pay(`2026-11-10 1${i}:00`, `P${i}`, 'H', 5000));
  const { kinds } = study(income);
  assert.deepEqual(kinds, []);
  assert.ok(income.every(row => row.risk.score < 40 && row.risk.alibi === 'gift'));
});

test('ночная серия: ночью пять переводов разным людям', () => {
  const path = [1, 2, 3, 4, 5].map(i => pay(`2026-11-10 03:0${i}`, 'A', `N${i}`, 30_000));
  assert.deepEqual(study(path).kinds, ['night']);
  assert.ok(alarm(path));
});

test('ночью трое друзей скинулись по мелочи: дела нет, риск средний', () => {
  const rows = [1, 2, 3].map(i => pay(`2026-11-10 01:0${i}`, 'A', `N${i}`, 4000));
  assert.deepEqual(study(rows).kinds, []);
  assert.ok(medium(rows));
});

test('один перевод ночью: просто не спится', () => {
  const row = pay('2026-11-10 03:05', 'A', 'B', 6000);
  study([...usualLife('A'), row]);
  assert.ok(row.risk.score < 40);
});

test('телепорт: Актобе и Алматы за двадцать минут', () => {
  const before = pay('2026-11-10 12:00', 'A', 'M', 4000, { channel: 'card' });
  const after = pay('2026-11-10 12:20', 'A', 'M', 9000, { channel: 'card', city: 'Алматы' });
  const { kinds } = study([...usualLife('A', 4000), before, after]);
  assert.deepEqual(kinds, ['teleport']);
  assert.ok(after.risk.score >= 70 && before.risk.score < 70);
});

test('телепорт без других странностей: средний риск, одного города для тревоги мало', () => {
  const trip = (channel, time) => {
    const after = pay(`2026-11-10 ${time}`, 'A', 'новый магазин', 4100, { channel, city: 'Алматы' });
    return { after, ...study([...usualLife('A', 4000), pay('2026-11-10 12:00', 'A', 'M', 4000, { channel }), after]) };
  };
  for (const channel of ['card', 'atm']) {
    const { kinds, after } = trip(channel, '12:20');
    assert.deepEqual(kinds, ['teleport']);
    assert.ok(medium([after]), `вышло ${after.risk.score}`);
  }
  assert.deepEqual(trip('card', '14:30').kinds, ['teleport'],
    'за два с половиной часа до Алматы не успеть: лететь два часа и ещё аэропорт');
  assert.deepEqual(trip('card', '15:30').kinds, []);
  for (const channel of ['mobile', 'web'])
    assert.deepEqual(trip(channel, '12:20').kinds, [], 'с телефона и с сайта платят откуда угодно');
});

test('на следующий день в Алматы можно и долететь', () => {
  const card = { channel: 'card' };
  const rows = [
    ...usualLife('A', 4000), pay('2026-11-10 12:00', 'A', 'M', 4000, card),
    pay('2026-11-11 12:20', 'A', 'M', 4500, { ...card, city: 'Алматы' })
  ];
  assert.deepEqual(study(rows).kinds, []);
});

test('скачок: в сорок раз больше обычного', () => {
  const row = pay('2026-11-10 12:00', 'A', 'B', 200_000);
  assert.deepEqual(study([...usualLife('A'), row]).kinds, ['amount']);
  assert.ok(row.risk.score >= 70);
});

test('крупная покупка в магазине: тревоги нет', () => {
  const customers = Array.from(
    { length: 20 },
    (_, i) => pay(`2026-11-${String(2 + i % 10).padStart(2, '0')} 13:${10 + i}`, `K${i}`, 'SHOP', 7000 + i * 100));
  const row = pay('2026-11-10 12:00', 'A', 'SHOP', 200_000);
  assert.deepEqual(study([...customers, ...usualLife('A'), row]).kinds, []);
  assert.ok(row.risk.score < 40 && row.risk.alibi === 'purchase');
});

test('зарплата: одна фирма днём платит двадцати людям', () => {
  const salary = Array.from(
    { length: 20 },
    (_, i) => pay(`2026-11-10 10:${10 + i}`, 'FIRM', `W${i}`, 200_000 + i * 5000, { age: 1500 }));
  assert.deepEqual(study(salary).kinds, []);
  assert.ok(salary.every(row => row.risk.score < 40 && row.risk.alibi === 'salary'));
});

test('город, новый счёт и банкомат сами по себе высокий риск не дают', () => {
  const row = pay('2026-11-10 12:00', 'NEW', 'B', 120_000, { age: 3, channel: 'atm', city: 'Атырау' });
  study([row]);
  assert.ok(row.risk.score < 70, `вышло ${row.risk.score}`);
});

test('перевод самому себе не делает ни кольца, ни цепочки, ни дробления', () => {
  const ring = [
    pay('2026-11-10 10:00', 'A', 'B', 100_000), pay('2026-11-10 10:20', 'B', 'B', 99_000),
    pay('2026-11-10 10:40', 'B', 'A', 98_000),
  ];
  assert.ok(!study(ring).kinds.includes('ring'));
  const split = ['10:00', '10:40', '11:30'].map(time => pay(`2026-11-10 ${time}`, 'A', 'A', 49_900));
  assert.deepEqual(study(split).kinds, []);
  assert.ok(split.every(row => row.risk.score < 40 && row.risk.alibi === 'self'));
});

test('города понимает на казахском и латиницей, а незнакомые не путает', () => {
  const visit = (time, city) => pay(`2026-11-10 ${time}`, 'A', 'M', 4000, { channel: 'card', city });
  const trip = (from, to) => study([...usualLife('A', 4000), visit('12:00', from), visit('12:20', to)]).kinds;
  assert.deepEqual(trip('Ақтөбе', 'Қарағанды'), ['teleport']);
  assert.deepEqual(trip('Aktobe', 'г. Алматы'), ['teleport']);
  assert.deepEqual(trip('Ақтөбе', 'Актобе'), []);
  assert.deepEqual(trip('constructor', 'Алматы'), []);
});

test('счёт, на который за два дня пришло 20 000 платежей, не вешает разбор', () => {
  const minute = Date.parse('2026-11-10T08:00:00Z');
  const row = (i, from, to, amount) => ({
    id: `B${i}`, time: minute + i * 8000, from, to, amount, channel: 'mobile', city: 'Актобе', age: 900,
  });
  const income = Array.from({ length: 20_000 }, (_, i) => row(i, `P${i % 9000}`, 'BANK', 3000 + i % 7000));
  const both = Array.from(
    { length: 20_000 },
    (_, i) => (i % 2 ? row(i, `P${i % 9000}`, 'BANK', 100_000) : row(i, 'BANK', `Q${i % 7000}`, 99_000)));
  for (const rows of [[...income, row(20_000, 'BANK', 'Z', 5000)], both]) {
    const began = performance.now();
    study(rows);
    const spent = performance.now() - began;
    // обычно меньше секунды, но на GitHub машина слабее. Если разбор снова пойдёт по кругу, это будут минуты
    assert.ok(spent < 5000, `разбор занял ${Math.round(spent)} мс`);
  }
});

const ten = (from, amount, options) => Array.from({ length: 10 }, (_, i) =>
  pay(`2026-11-10 1${Math.floor(i / 2)}:${i % 2 ? '40' : '10'}`, from, `новый ${i}`, amount + i * 300, options));

test('веер: крупные суммы сразу десятерым, и всем впервые', () => {
  const fan = ten('A', 90_000), { kinds, cases, accounts } = study([...usualLife('A'), ...fan]);
  assert.deepEqual(kinds, ['fan']);
  assert.ok(alarm(fan));
  assert.match(cases[0].title, /^Веер: 10.человек$/);
  assert.equal(accounts.get('A').role, 'разослал деньги');
  assert.ok(accounts.get('A').risk.score < 70, 'человека могли обмануть, высокий риск ему не ставим');
});

test('на обычную жизнь веером пёс не лает', () => {
  const calm = rows => assert.deepEqual(study(rows).kinds, []);
  calm([...usualLife('A'), ...ten('A', 9_000)]); // скинулись десятерым понемногу
  calm([...usualLife('A'), ...ten('A', 90_000).slice(0, 4)]); // четверым: родным и друзьям
  calm(ten('фирма', 150_000, { channel: 'web', age: 900 }).slice(0, 6)); // маленькая фирма платит шестерым с сайта
  // первая зарплата новой фирмы: раньше она ничего не отправляла, и сравнить не с чем
  assert.ok(!study([...usualLife('A'), ...ten('фирма', 250_000, { age: 40 })]).kinds.includes('fan'));
  const friends = ten('A', 5_000).map((row, i) => ({ ...row, id: `D${i}`, time: row.time - 5 * 24 * 60 * 60_000 }));
  assert.ok(!study([...friends, ...ten('A', 90_000)]).kinds.includes('fan'), 'этим людям он платил и раньше');
});

test('масштаб файла: суммы в десять раз меньше, а тревоги те же самые', () => {
  const rows = readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8')).rows;
  const alarms = scale =>
    analyze(rows.map(row => ({
      ...row, amount: row.amount * scale,
    }))).rows.filter(row => row.risk.score >= 70).map(row => row.id);
  const usual = alarms(1);
  for (const scale of [0.01, 0.1, 0.5, 2, 10, 100]) assert.deepEqual(alarms(scale), usual, `суммы × ${scale}`);
});

test('дубль: ту же сумму второй раз платят на один и тот же счёт', () => {
  const wages = [182_000, 214_500, 167_300, 240_000];
  const paid = wages.map((sum, i) => pay(`2026-11-10 11:0${i}`, 'ФИРМА', `рабочий ${i}`, sum));
  const again = wages.map((sum, i) => pay(`2026-11-10 12:1${i}`, 'ФИРМА', 'СВОЙ', sum));
  const { cases, accounts } = study([...paid, ...again]);
  assert.deepEqual(cases.map(item => item.kind), ['double']);
  assert.deepEqual(cases[0].rows, again, 'настоящую зарплату не трогаем');
  assert.ok(again.every(row => row.risk.score >= 70) && paid.every(row => row.risk.score < 70));
  assert.ok(accounts.get('СВОЙ').risk.score >= 70 && accounts.get('ФИРМА').victim);
  const kids = [1, 2, 3, 4].flatMap(day => ['дочь', 'сын'].map((kid, i) =>
    pay(`2026-11-1${day} 09:0${i}`, 'МАМА', kid, 15_000)));
  assert.deepEqual(study(kids).kinds, [], 'двоим детям поровну: сумма каждый раз одна и та же');
});

test('крупная сумма по частям: подряд и одному человеку', () => {
  const life = Array.from({ length: 12 }, (_, i) => usualLife(`Ж${i}`, 20_000)).flat();
  const parts = [146_300, 98_750, 171_200].map((sum, i) => pay(`2026-11-20 14:1${i * 3}`, 'A', 'Z', sum));
  const { cases, accounts } = study([...life, ...parts]);
  assert.equal(cases.length, 1);
  assert.match(cases[0].title, /^Крупная сумма по частям/);
  assert.ok(accounts.get('A').victim, 'отправителя могли обмануть');
  const slow = parts.map((row, i) => ({ ...row, time: row.time + i * 20 * 60 * 60 * 1000 }));
  assert.deepEqual(study([...life, ...slow]).kinds, [], 'в разные дни это просто переводы');
});

test('под копирку: сначала мелочь для пробы, потом крупная сумма на тот же счёт', () => {
  const probes = [1, 2, 3].flatMap(i => [
    pay(`2026-11-1${i} 03:00`, `V${i}`, 'X', 150), pay(`2026-11-1${i} 03:40`, `V${i}`, 'X', 400_000 + i * 1000)]);
  const { cases, accounts } = study([...probes, pay('2026-11-13 04:30', 'X', 'Z', 1_190_000)]);
  assert.deepEqual(cases.map(item => item.kind), ['copy']);
  assert.equal(cases[0].amount, 1_206_450);
  assert.equal(cases[0].rows.length, 7, 'и то, что ушло дальше');
  assert.ok(accounts.get('X').risk.score >= 70 && accounts.get('V1').victim);
  assert.deepEqual(study(probes.slice(0, 2)).kinds, [], 'один человек проверил перевод на сто тенге: обычное дело');
});

test('под копирку: трое оплатили один и тот же список счетов', () => {
  const bills = sums => ['A', 'B', 'C'].flatMap((from, i) => sums.map((sum, j) =>
    pay(`2026-11-1${i} 1${j}:30`, from, `R${j}`, sum)));
  assert.deepEqual(study(bills([48_213, 121_007, 35_440])).kinds, ['copy']);
  assert.deepEqual(study(bills([5000, 5000, 5000])).kinds, [], 'поровну скидываются и друзья');
});

test('наживка: взнос берут на один счёт, а прибыль присылают с другого', () => {
  const tasks = ['A', 'B', 'C'].flatMap((who, i) => [
    pay(`2026-11-1${i} 11:00`, who, 'КАССА', 10_000 + i * 1000), pay(`2026-11-1${i} 11:40`, 'РОБОТ', who, 12_500),
    pay(`2026-11-1${i} 15:00`, who, 'КАССА', 180_000)]);
  const { cases, accounts } = study(tasks);
  assert.deepEqual(cases.map(item => item.kind), ['bait']);
  assert.ok(['КАССА', 'РОБОТ'].every(id => accounts.get(id).risk.score >= 70));
  assert.ok(['A', 'B', 'C'].every(id => accounts.get(id).victim));
});

test('кольцо туда и обратно: четверо вернули деньги, и каждый оставил себе одну и ту же долю', () => {
  const loops = keep => [1, 2, 3, 4].flatMap(i => [
    pay(`2026-11-0${i} 10:00`, 'H', `P${i}`, 100_000 * i),
    pay(`2026-11-0${i + 2} 11:0${i}`, `P${i}`, 'H', Math.round(100_000 * i * (1 - keep(i))))]);
  const { cases } = study(loops(() => 0.013));
  assert.deepEqual(cases.map(item => item.kind), ['ring']);
  assert.match(cases[0].story, /каждый оставил себе 1,3%/);
  assert.deepEqual(study(loops(i => i / 100)).kinds, [], 'вернули по-разному: просто долги');
});

test('тропа: троих по очереди провели по одним и тем же счетам, хотя суммы и дни у всех разные', () => {
  const walk = (who, day, small, big) => [
    pay(`2026-11-${day} 10:00`, who, 'ПРОБА', small), pay(`2026-11-${day + 1} 15:00`, who, 'ФОНД', big),
    pay(`2026-11-${day + 3} 12:00`, who, 'НАЛОГ', Math.round(big / 7))];
  const rows = [...walk('A', 10, 7000, 310_000), ...walk('B', 13, 22_000, 540_000), ...walk('C', 17, 12_500, 195_000)];
  const { cases, accounts } = study(rows);
  assert.deepEqual(cases.map(item => item.kind), ['path']);
  assert.equal(cases[0].rows.length, 9, 'и третий общий счёт');
  assert.ok(alarm(rows));
  assert.ok(['ПРОБА', 'ФОНД', 'НАЛОГ'].every(id => accounts.get(id).risk.score >= 70));
  assert.ok(['A', 'B', 'C'].every(id => accounts.get(id).victim));
  assert.ok(study(rows.slice(0, 6)).kinds.every(kind => kind !== 'path'), 'двое могли совпасть случайно');
});

test('телепорт: если свой город стоит в конце, чужими считаем оплаты до него', () => {
  const home = [2, 3, 5, 6].map(day => pay(`2026-11-0${day} 13:00`, 'A', 'кафе', 3000, { channel: 'card' }));
  const thief = [0, 4, 9].map(minute => pay(`2026-11-20 11:0${minute}`, 'A', 'лавка', 21_000, {
    channel: 'card', city: 'Алматы',
  }));
  const own = pay('2026-11-20 11:40', 'A', 'аптека', 2500, { channel: 'card' });
  const { cases } = study([...home, ...thief, own]);
  assert.equal(cases[0].amount, 63_000);
  assert.ok(alarm(thief) && medium([own]));
});

test('пирамида, второй круг: после выплаты трое несут ещё больше на один и тот же новый счёт', () => {
  const rounds = [['A', 'X', 3], ['B', 'Y', 4], ['C', 'Z', 5]].flatMap(([first, second, day]) => [
    pay(`2026-11-0${day} 12:00`, first, 'КАССА', day * 20_000),
    pay(`2026-11-1${day} 10:00`, second, 'КАССА', day * 27_000),
    pay(`2026-11-1${day} 15:00`, 'КАССА', first, day * 25_000),
    pay(`2026-11-1${day + 1} 18:00`, first, 'НОВЫЙ', day * 31_000)]);
  const { cases, accounts } = study(rounds);
  assert.deepEqual(cases.map(({ kind, rows }) => [kind, rows.length]), [['pyramid', 12]]);
  assert.match(cases[0].story, /Потом они принесли ещё 372\s000\s₸ на НОВЫЙ\.$/);
  assert.ok(alarm(rounds) && accounts.get('НОВЫЙ').risk.score >= 70 && accounts.get('A').victim);
});

test('пирамида: одну выплату покрывают несколько взносов поменьше, и последние вкладчики тоже в деле', () => {
  const wave = (names, day, amount) => names.map((who, i) => pay(`2026-11-0${day + i} 12:00`, who, 'ФОНД', amount));
  const back = (names, day, amount) => names.map((who, i) => pay(`2026-11-${day + i} 15:00`, 'ФОНД', who, amount));
  const rows = [
    ...wave(['A', 'B', 'C'], 1, 20_000), ...wave(['D', 'E', 'F', 'G'], 5, 21_000), ...back(['A', 'B', 'C'], 10, 26_000)
  ];
  const { cases } = study(rows);
  assert.deepEqual(cases.map(({ kind, rows: own }) => [kind, own.length]), [['pyramid', 10]]);
  assert.ok(alarm(rows));
});

test('дубль: у разных людей сумму покупки тут же списали ещё раз, и всегда на один счёт', () => {
  const buy = (who, day, amount) => [pay(`2026-11-0${day} 13:00`, who, `кафе ${who}`, amount, { channel: 'card' }),
    pay(`2026-11-0${day} 13:07`, who, 'ЛИШНИЙ', amount, { channel: 'card' })];
  const people = [['A', 2, 14_350], ['B', 3, 21_990], ['C', 5, 8_740], ['D', 6, 17_260]].map(args => buy(...args));
  const { cases, accounts } = study(people.flat());
  assert.match(cases.map(item => item.title).join(), /^Дубль: 4\sчеловека$/);
  assert.ok(alarm(people.map(([, copy]) => copy)) && calm(people.map(([first]) => first)));
  assert.ok(accounts.get('ЛИШНИЙ').risk.score >= 70 && accounts.get('A').victim);
  assert.ok(!study(people.slice(0, 3).flat()).kinds.includes('double'), 'трое могли заплатить так сами');
});

test('дробление: суммы чуть ниже круглой одному человеку несут несколько людей', () => {
  const rows = [['A', 2, 98_500], ['B', 2, 99_100], ['A', 4, 97_800], ['C', 5, 99_600], ['B', 6, 98_900]]
    .map(([who, day, amount]) => pay(`2026-11-0${day} 14:00`, who, 'СБОР', amount));
  const { cases } = study(rows);
  assert.deepEqual(cases.map(item => [item.kind, item.rows.length]), [['split', 5]]);
  assert.match(cases[0].story, /от 3\sчеловек, и всё на один счёт СБОР/);
});

test('стая из двух счетов: нужны четыре общих получателя', () => {
  const visit = (who, start, targets) => targets.map((to, i) => pay(`2026-11-07 ${start + i}:20`,
    who,
    to,
    31_000 + i * 7_300 + start * 100));
  const four = ['P', 'R', 'S', 'T'];
  assert.deepEqual(study([...visit('A', 10, four), ...visit('B', 11, four)]).kinds, ['pack']);
  assert.ok(!study([...visit('A', 10, four.slice(1)), ...visit('B', 11, four.slice(1))]).kinds.includes('pack'));
});

test('крупные переводы подряд разным людям: со счёта забирают всё', () => {
  const usual = [1, 2, 3, 4, 5].map(day => pay(`2026-11-0${day} 12:00`, 'A', `знакомый ${day}`, 9_000));
  const drain = ['X', 'Y', 'X', 'Z', 'Y'].map((to, i) => pay(`2026-11-20 14:${10 + i * 12}`, 'A',
    to,
    64_000 + i * 3_000));
  const { cases, accounts } = study([...usual, ...drain]);
  assert.match(cases.map(item => item.title).join(), /^Крупные переводы подряд: 5\sпереводов$/);
  assert.ok(alarm(drain) && calm(usual) && accounts.get('A').victim);
});

test('обменник: двум счетам платят по очереди, а комиссия каждый раз одна и та же', () => {
  const deal = (day, desk, other, amount, fee) => [
    pay(`2026-11-0${day} 12:00`, `клиент ${day}`, desk, amount),
    pay(`2026-11-0${day} 12:17`, other, `гость ${day}`, Math.round(amount * (1 - fee))),
  ];
  const sums = [310_500, 142_900, 488_000, 205_300, 97_400];
  const turns = sums.map((sum, i) => deal(i + 1, i % 2 ? 'Б' : 'А', i % 2 ? 'А' : 'Б', sum, 0.021));
  const { cases: [item], accounts, kinds } = study(turns.flat());
  assert.deepEqual(kinds, ['exchange']);
  assert.ok(alarm(turns.flat()));
  assert.match(item.story, /^Люди платят на счёт А или Б, .* без 2,1% кому-то ещё\. Так было 5\sраз/);
  assert.equal(accounts.get('Б').role, 'касса обменника');
  assert.ok(accounts.get('клиент 1').victim && accounts.get('гость 2').victim);

  const oneWay = sums.map((sum, i) => deal(i + 1, 'А', 'Б', sum, 0.021));
  assert.match(study(oneWay.flat()).cases[0].story, /^Люди платят на счёт А, а счёт Б вскоре отправляет/);
  const chance = sums.map((sum, i) => deal(i + 1, 'А', 'Б', sum, 0.011 + i * 0.009));
  assert.ok(!study(chance.flat()).kinds.includes('exchange'), 'комиссия разная: это совпадение');
  assert.ok(!study(turns.slice(0, 3).flat()).kinds.includes('exchange'), 'трёх сделок мало');
});
