// Выписка обычного магазина: покупатели, поставщики, аренда, зарплаты. На неё пёс не лает, а кражу с такого счёта видит.
// И обратное: счёт, куда мошенники неделями собирают чужие деньги, за магазин себя не выдаст.
import assert from 'node:assert/strict';
import test from 'node:test';
import { accountText } from '../src/dog/talk.js';
import { VIEWS } from '../src/dog/views.js';
import { randomFrom } from '../src/fox/town.js';
import { pay, study } from './help.js';

const day = i => `2026-${i < 30 ? '10' : '11'}-${String(i % 30 + 1).padStart(2, '0')}`;
const at = (i, minutes) => `${day(i)} ${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const loud = result => result.rows.filter(row => row.risk.score >= 40);

/** Два месяца магазина на одном счёте. max: самый большой чек. */
function shop(seed, { max = 25_000, days = 60 } = {}) {
  const { whole: from } = randomFrom(seed), rows = [];
  const spend = (i, minutes, to, sum) => rows.push(pay(at(i, minutes), 'Магазин', to, sum, { channel: 'web', age: 900 }));
  for (let i = 0; i < days; i++) {
    for (let k = from(8, 25); k--;)
      rows.push(pay(
        at(i, from(540, 1250)), `покупатель ${from(1, 300)}`, 'Магазин', from(5, max / 100) * 100, { channel: k % 3 ? 'mobile' : 'card' }
      ));
    if (i % 3 === 1) spend(i, from(600, 1000), `поставщик ${from(1, 4)}`, from(60, 300) * 1000);
    if (i % 30 === 4) spend(i, 660, 'аренда', 250_000);
    if (i % 15 === 9) for (let k = 1; k <= 5; k++) spend(i, 720 + k, `работник ${k}`, 90_000 + k * 7000);
    if (i % 7 === 6) spend(i, 1200, 'хозяин', from(10, 20) * 10_000);
  }
  return rows;
}
/** Обычная таблица без канала, города и возраста счёта. */
const plain = rows => rows.map(row => ({ ...row, channel: '', city: '', age: null }));

test('два месяца магазина: ни одной тревоги, и в обычной таблице тоже', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    for (const rows of [shop(seed), shop(seed, { max: 150_000 })]) {
      for (const list of [rows, plain(rows)]) {
        const result = study(list);
        assert.deepEqual(result.kinds, []);
        assert.deepEqual(loud(result).map(row => `${row.from} → ${row.to} ${row.amount}`), []);
        assert.equal(result.accounts.get('Магазин').shop, true);
      }
    }
  }
});

test('ночью с магазина уводят деньги: пёс лает только на кражу и не говорит «ничего странного»', () => {
  for (const seed of [1, 2, 3]) {
    const theft = [195_000, 190_000, 198_000, 192_000].map((sum, k) => pay(at(50, 125 + k * 8), 'Магазин', `чужой ${k}`, sum, { age: 900 }));
    const result = study([...shop(seed), ...theft]), account = result.accounts.get('Магазин');
    assert.deepEqual(result.kinds, ['night']);
    assert.deepEqual(new Set(loud(result)), new Set(theft));
    assert.doesNotMatch(accountText(account).join(' '), /Ничего странного/);
    assert.equal(VIEWS.account({ id: 'Магазин' }, { result }).picture.crowd, undefined, 'картинка со спокойной толпой тут обманула бы');
  }
});

/** Большой магазин: почти все покупатели впервые, а выручку каждый вечер забирает хозяин. */
function sweeper(seed, days) {
  const { whole: from } = randomFrom(seed), rows = [];
  for (let i = 0; i < days; i++) {
    let pot = 0;
    for (let k = from(10, 25); k--;) {
      const sum = from(8, 220) * 100;
      rows.push(pay(at(i, from(540, 1200)), `покупатель ${from(1, 5000)}`, 'Магазин', sum));
      pot += sum;
    }
    rows.push(pay(at(i, 1230), 'Магазин', 'хозяин', Math.round(pot * from(75, 92) / 100), { age: 700 }));
  }
  return rows;
}

test('хозяин каждый вечер забирает выручку большого магазина: пёс молчит', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    for (const days of [5, 14, 28]) {
      const rows = sweeper(seed, days);
      for (const list of [rows, plain(rows)])
        assert.deepEqual(loud(study(list)).map(row => `${row.from} → ${row.to} ${row.amount}`), [], `${seed}, ${days} дней`);
    }
  }
});

test('то же самое на новом счёте похоже на сбор чужих денег', () => {
  const rows = sweeper(1, 14).map(row => (row.from === 'Магазин' ? { ...row, age: 20 } : row));
  assert.ok(study(rows).kinds.includes('collector'));
});

/** Чужие деньги: каждый день новые люди, а собранное уходит утром, вечером или раз в два дня. */
function dropper(seed, { every = 1, hour = 19, bosses = 1 }) {
  const { whole: from } = randomFrom(seed), rows = [];
  for (let i = 0, pot = 0; i < 14; i++) {
    for (let k = from(5, 9); k--;) {
      const sum = from(20, 90) * 1000;
      rows.push(pay(at(i, from(560, 1020)), `человек ${i}-${k}`, 'Сборщик', sum));
      pot += sum;
    }
    if ((i + 1) % every) continue;
    rows.push(pay(at(hour < 12 ? i + 1 : i, hour * 60), 'Сборщик', `главный ${i % bosses}`, Math.round(pot * 0.95), { age: 40 }));
    pot = 0;
  }
  return rows;
}

test('на счёт две недели собирают деньги и каждый раз всё выводят: видно каждый сбор', () => {
  for (const [name, options, count] of [
    ['каждый вечер', {}, 14], ['наутро', { hour: 7 }, 14], ['раз в два дня', { every: 2 }, 7],
    ['раз в два дня трём', { every: 2, bosses: 3 }, 7],
  ]) {
    const rows = dropper(7, options), result = study(rows);
    assert.equal(result.accounts.get('Сборщик').shop, false, name);
    assert.equal(result.kinds.filter(kind => kind === 'collector').length, count, name);
    assert.equal(loud(result).length, rows.length, name);
  }
});

test('большую сумму три вечера подряд отправили кусками одному человеку: это дробление', () => {
  const rows = [198_000, 199_000, 197_000].map((sum, i) => pay(at(i, 1200), 'Кто-то', 'друг', sum));
  assert.deepEqual(study(rows).kinds, ['split']);
});

test('мелкая трата между сборами в дело не попадает', () => {
  const rows = dropper(7, { every: 2 }), lunch = pay(at(1, 780), 'Сборщик', 'кафе', 9000, { age: 40 });
  assert.ok(study([...rows, lunch]).cases.every(item => !item.rows.includes(lunch)));
});

test('днём подряд заплатили своим работникам: это не серия, а новым людям: серия', () => {
  const wages = month => [1, 2, 3, 4, 5].map(k => pay(
    `2026-${month}-10 12:0${k}`, 'Фирма', `работник ${k}`, 90_000 + k * 5000, { channel: 'web', age: 900 }
  ));
  assert.ok(loud(study([...wages('10'), ...wages('11')])).length === 0);
  assert.equal(loud(study(wages('11'))).length, 5, 'в первый раз пёс этих людей ещё не знает');
});
