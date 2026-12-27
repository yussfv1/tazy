// Файл на диске меняется, пока приложение открыто: в него дописали переводы, исправили сумму или положили на
// его место другой.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.js';
import { DAY, money } from '../src/core/words.js';
import { Alarms } from '../src/dog/alarms.js';
import { Duty } from '../src/dog/duty.js';
import { isNumber, splitSecrets } from '../src/dog/talk.js';
import { byKey, movedTo, withKey } from '../src/ui/moved.js';
import { pay, usualLife } from './help.js';

const quiet = [...usualLife('Аня'), ...usualLife('Болат'), ...usualLife('Вера')];
const chain = [
  pay('2026-11-20 12:00', 'Аня', 'Болат', 300_000), pay('2026-11-20 12:30', 'Болат', 'Вера', 285_000),
  pay('2026-11-20 13:00', 'Вера', 'касса', 270_000, { channel: 'atm' }),
];
const study = rows => analyze([...rows].map(row => ({ ...row })).sort((a, b) => a.time - b.time));
const all = [...quiet, ...chain];

test('дописали строки: лает только на новое', () => {
  const duty = new Duty(quiet);
  assert.equal(duty.reread(quiet).length, 0);
  assert.equal(duty.reread(all)[0].item.kind, 'chain');
  assert.equal(duty.reread(all).length, 0, 'второй раз про то же самое не лает');
});

test('в файл начали писать другой день с теми же номерами: это новые переводы', () => {
  const duty = new Duty(all), next = all.map(row => ({ ...row, time: row.time + 7 * DAY }));
  assert.equal(duty.reread(next)[0].item.kind, 'chain');
  assert.equal(duty.rows.length, next.length, 'прошлый день пёс забыл');
});

test('сумму исправили: старая тревога уходит, новая сумма считается заново', () => {
  const duty = new Duty(quiet), alarms = new Alarms();
  alarms.add(duty.reread([...quiet, chain[0]]));
  assert.equal(alarms.list.length, 1);
  const right = { ...chain[0], amount: 3000 }, now = [...quiet, right];
  const news = duty.reread(now);
  alarms.keep(row => now.some(({ id, amount }) => id === row.id && amount === row.amount));
  alarms.add(news);
  assert.equal(alarms.list.length, 0, 'обычная сумма, лаять не на что');
});

test('файл заменили: то, чего в нём нет, больше не показываем', () => {
  const old = study(all), other = study([...usualLife('Гани'), ...usualLife('Дина')]), move = movedTo(old, other, []);
  assert.equal(move({ type: 'case', id: 1 }), null);
  assert.equal(move({ type: 'row', id: chain[0].id }), null);
  assert.equal(move({ type: 'account', id: 'Болат' }), null);
  assert.deepEqual(movedTo(old, study(all), [])({ type: 'account', id: 'Болат' }), { type: 'account', id: 'Болат' });
});

test('номер дела сдвинулся: и выбор, и «Назад» в браузере ведут к тому же делу', () => {
  const longer = [['Гани', 'Дина'], ['Дина', 'Ерлан'], ['Ерлан', 'Жан'], ['Жан', 'Зере']]
    .map(([from, to], i) => pay(`2026-11-22 03:${i}0`, from, to, 900_000 - i * 9000, { age: 12 }));
  const old = study(all);
  const now = study([...all, ...usualLife('Гани'), ...longer]);
  const has = ({ rows }) => rows.some(({ id }) => id === chain[0].id);
  const item = old.cases.find(has), same = now.cases.find(has);
  assert.notEqual(same.number, item.number, 'иначе проверять нечего');
  const target = { type: 'case', id: item.number };
  assert.deepEqual(movedTo(old, now, [])(target), { type: 'case', id: same.number });
  assert.deepEqual(byKey(withKey(target, item), now), { type: 'case', id: same.number });
});

test('прячем суммы и номера любого вида, а обычные слова оставляем', () => {
  const ids = ['Z0040', 'acc0162', 'ACC-0217', '4400123412341234', 'KZ75 125K ZT10'];
  const result = study(ids.flatMap(id => usualLife(id, 5000, 'магазин')));
  const hidden = text => splitSecrets(text, word => isNumber(word, result))
    .filter(part => part.secret)
    .map(part => part.text);
  for (const id of ids.slice(0, 4))
    assert.deepEqual(hidden(`${id} отправил ${money(90_000)} за 13 минут.`), [id, money(90_000)]);
  assert.deepEqual(hidden('KZ75 125K ZT10, низкий риск'), ['KZ75 125K ZT10']);
  assert.deepEqual(hidden('код 125K, риск 1'), ['125K'], 'кусок такого номера тоже номер');
  assert.equal(splitSecrets('Через 49 минут 96% ушло дальше.', word => isNumber(word, result)).length, 1);
});
