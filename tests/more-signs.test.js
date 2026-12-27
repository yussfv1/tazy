// Схемы, которых мы сначала не замечали: их показал шестой экзамен. И рядом честные случаи, похожие на них.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alarmText } from '../src/dog/talk.js';
import { pay, study } from './help.js';

const alarm = rows => rows.every(row => row.risk.score >= 70);
const plain = text => text.replaceAll('\u00a0', ' ');
/** Один человек идёт по счетам: каждый следующий перевод через 10 минут. */
const walk = (day, from, stops, sums) => sums.map((sum, i) => pay(
  `2026-11-${day} 12:${10 + i * 10}`,
  from,
  stops[i],
  sum));

test('длинная тропа: люди в разные дни прошли по одним счетам и каждый раз отправляли больше', () => {
  const stops = ['Счёт 1', 'Счёт 2', 'Счёт 3'];
  const first = walk('10', 'Айгуль', stops, [45_000, 90_000, 210_000]);
  const second = walk('11', 'Болат', stops, [38_000, 120_000, 260_000]);
  const late = walk('15', 'Вера', stops, [60_000, 80_000, 105_000]);
  const { cases: [item], kinds, accounts } = study([...first, ...second, ...late]);
  assert.deepEqual(kinds, ['path']);
  assert.ok(alarm([...first, ...second, ...late]));
  assert.match(plain(item.story),
    /^3 человека прошли по одним и тем же счетам в одном порядке: Счёт 1, Счёт 2, Счёт 3\./);
  assert.ok(accounts.get('Вера').victim, 'того, кого вели по шагам, пёс не обвиняет');
  assert.equal(accounts.get('Счёт 3').role, 'счёт на тропе');

  assert.deepEqual(study(first).kinds, [], 'один человек дорогу не доказывает');
  const smaller = walk('11', 'Болат', stops, [260_000, 120_000, 38_000]);
  assert.ok(!study([...first, ...smaller]).kinds.includes('path'), 'второй платил всё меньше: это не те же шаги');
});

test('стая: ещё один человек прошёл по тем же счетам через четыре дня', () => {
  const stops = ['Счёт 1', 'Счёт 2', 'Счёт 3', 'Счёт 4', 'Счёт 5'];
  const pack = ['Айгуль', 'Болат'].flatMap((id, i) =>
    walk('10', id, stops, [50_000, 110_000, 240_000, 400_000, 650_000].map(sum => sum + i * 7000)));
  const late = walk('14', 'Вера', stops, [50_000, 90_000, 200_000, 310_000, 500_000]);
  const { cases, accounts } = study([...pack, ...late]);
  assert.equal(cases.length, 1);
  assert.ok(late.every(row => cases[0].rows.includes(row)), 'она в том же деле');
  assert.ok(alarm(late));
  assert.ok(accounts.get('Вера').risk.score > 0);
});

test('пирамида с процентами: людям дважды заплатили поровну, и они принесли ещё больше', () => {
  const invest = (id, stake, gain, more) => [
    pay('2026-11-02 12:00', id, 'Фонд', stake), pay('2026-11-08 12:00', 'Фонд', id, gain),
    pay('2026-11-14 12:00', 'Фонд', id, gain), pay('2026-11-16 12:00', id, 'Фонд', more),
  ];
  const paid = [...invest('Асан', 100_000, 20_000, 300_000), ...invest('Дина', 150_000, 30_000, 450_000)];
  const rows = [
    ...paid, pay('2026-11-15 10:00', 'Ерлан', 'Фонд', 200_000), pay('2026-11-15 12:00', 'Жанна', 'Фонд', 150_000),
  ];
  const { cases: [item], kinds, accounts } = study(rows);
  assert.deepEqual(kinds, ['pyramid']);
  assert.ok(alarm(rows));
  assert.match(plain(rows[0].risk.reasons[0].text), /^Счёт раз за разом платил 2 людям одинаковый процент/);
  assert.match(plain(item.now.text),
    /^Судя по файлу, 1 250 000 ₸ ещё на счёте Фонд\. Остальное, 100 000 ₸, уже ушло\.$/);
  assert.equal(accounts.get('Фонд').role, 'собирает на пирамиду');
  assert.ok(accounts.get('Ерлан').victim);

  assert.ok(!study(paid).kinds.includes('pyramid'), 'сын дважды занял у родителей и отдаёт частями');
});

test('общая касса: сложились на один счёт, а выигрыш пришёл со второго', () => {
  const bets = [['Ильяс', 16_000], ['Марат', 14_000], ['Олег', 12_000], ['Рустам', 18_000]]
    .map(([id, sum], i) => pay(`2026-11-10 21:0${i}`, id, 'Касса', sum));
  const moved = pay('2026-11-10 23:00', 'Касса', 'Второй', 56_000);
  const won = [pay('2026-11-10 23:20', 'Второй', 'Марат', 31_000), pay('2026-11-10 23:25', 'Второй', 'Олег', 21_000)];
  const rows = [...bets, moved, ...won], { cases: [item], kinds, accounts } = study(rows);
  assert.deepEqual(kinds, ['ring']);
  assert.ok(alarm(rows));
  assert.equal(item.title.replaceAll('\u00a0', ' '), 'Общая касса: 4 человека');
  assert.match(plain(item.now.text), /^Разошлись по 2 счетам\. Судя по файлу, там ещё 52 000 ₸/);
  assert.equal(accounts.get('Касса').role, 'общая касса');
  assert.equal(accounts.get('Марат').role, 'платил в общую кассу');
  assert.match(
    plain(alarmText({ item, row: rows.at(-1), trail: rows }).map(part => part.strong ?? part.wide ?? part).join('')),
    /^4 человека сложили 60 000 ₸, а 2 человека получили деньги обратно/);

  assert.ok(!study([...bets, moved]).kinds.includes('ring'), 'скинулись и заплатили: обратно никто ничего не получил');
  const cancelled = bets.map(({ from, amount }, i) => pay(`2026-11-11 10:0${i}`, 'Второй', from, amount));
  assert.ok(!study([...bets, pay('2026-11-10 23:00', 'Касса', 'Второй', 60_000), ...cancelled]).kinds.includes('ring'),
    'поездка отменилась, и каждому вернули ровно его деньги');
});

test('обменник возвращает деньги тому же человеку, пусть и через несколько часов', () => {
  const sums = [310_500, 142_900, 488_000, 205_300, 97_400];
  const deals = fee => sums.flatMap((sum, i) => [
    pay(`2026-11-0${i + 1} 12:00`, `клиент ${i}`, 'А', sum),
    pay(`2026-11-0${i + 1} 1${4 + i % 3}:30`, 'Б', `клиент ${i}`, Math.round(sum * (1 - fee(i)))),
  ]);
  const { cases: [item], kinds } = study(deals(() => 0.03));
  assert.deepEqual(kinds, ['exchange']);
  assert.match(plain(item.story), /столько же без 3,0% им же\. Так было 5 раз/);
  assert.ok(!study(deals(i => 0.01 + i * 0.015)).kinds.includes('exchange'), 'комиссия каждый раз своя: это возвраты');
  const sales = Array.from({ length: 12 }, (_, i) =>
    pay(`2026-11-1${i % 9} 1${i % 8}:05`, `турист ${i}`, 'А', 60_000 + i * 7300));
  assert.ok(
    !study([...deals(() => 0.05), ...sales]).kinds.includes('exchange'),
    'касса продаёт билеты, пятеро их вернули');
});

test('проба счёта: хватит двух человек, если оба платили ещё и на второй общий счёт', () => {
  const caught = (day, id) => [
    pay(`2026-11-${day} 03:00`, id, 'Первый', 400), pay(`2026-11-${day} 03:10`, id, 'Второй', 180_000),
    pay(`2026-11-${day} 03:20`, id, 'Первый', 240_000),
  ];
  const rows = [...caught('10', 'Сауле'), ...caught('11', 'Тимур')], { cases: [item], kinds, accounts } = study(rows);
  assert.deepEqual(kinds, ['copy']);
  assert.ok(alarm(rows));
  assert.equal(item.way, 'probe');
  assert.match(plain(accounts.get('Второй').notes[0].text),
    /отправили 360 000 ₸ 2 человека, у которых перед этим проверили доступ/);
  const apart = rows.filter(row => row.to === 'Первый');
  assert.ok(!study(apart).kinds.includes('copy'), 'двое и один общий счёт: мало');
});

test('продавец рассчитывается с поставщиком: это не сборщик', () => {
  const sales = (day, city) => [12_000, 31_000, 8_500, 24_000, 17_500, 27_000]
    .map((sum, i) => pay(`2026-11-${day} 1${i}:15`, `покупатель ${day}-${i}`, 'Лавка', sum, { city: city(i) }));
  const supplier = day => pay(`2026-11-${day} 19:00`, 'Лавка', 'Поставщик', 105_000);
  const two = city => [...sales('10', city), supplier('10'), ...sales('13', city), supplier('13')];
  assert.deepEqual(study(two(() => 'Уральск')).kinds, []);
  const cafe = ['10', '13'].flatMap(day => [
    ...sales(day, () => 'Уральск'), pay(`2026-11-${day} 19:00`, 'Лавка', 'Мясо', 55_000),
    pay(`2026-11-${day} 19:05`, 'Лавка', 'Овощи', 48_000),
  ]);
  assert.deepEqual(study(cafe).kinds, [], 'поставщиков может быть и двое');
  assert.ok(
    study([...sales('10', () => 'Уральск'), supplier('10')]).kinds.includes('collector'),
    'один раз ничего не доказывает');
  assert.ok(study(two(i => (i % 2 ? 'Уральск' : 'Алматы'))).kinds.includes('collector'), 'покупатели со всей страны');
});
