// Ошибки из пятого разбора. Каждый тест сначала падал.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.js';
import { askAbout, checkAnswer } from '../src/core/ask-ai.js';
import { parseAmount, readTransactions } from '../src/core/csv.js';
import { explainAccount } from '../src/core/explain.js';
import { total } from '../src/core/ledger.js';
import { stillThere } from '../src/crypto/words.js';
import { Alarms } from '../src/dog/alarms.js';
import { Duty } from '../src/dog/duty.js';
import { sniff } from '../src/dog/sniff.js';
import { alarmText, splitSecrets } from '../src/dog/talk.js';
import { watchFile } from '../src/dog/watch-file.js';
import { readAnswers } from '../src/fox/answers.js';
import { compareOwn } from '../src/fox/check.js';
import { Town } from '../src/fox/town.js';
import { pay, study, usualLife } from './help.js';

const plain = text => text.replaceAll('\u00a0', ' ');
const said = parts => plain(parts.map(part => part.strong ?? part.wide ?? part).join(''));
const reasons = rows => rows.map(row => plain(row.risk.reasons.map(({ text }) => text).join(' ')));

test('в вопросе нейросети нет номеров ни в одной схеме', () => {
  const pot = [
    ...[16_000, 14_000, 12_000, 18_000].map((sum, i) => pay(`2026-11-10 21:0${i}`, `KZ-10${i}`, 'KZ-777', sum)),
    pay('2026-11-10 23:00', 'KZ-777', 'KZ-888', 56_000), pay('2026-11-10 23:20', 'KZ-888', 'KZ-101', 31_000),
    pay('2026-11-10 23:25', 'KZ-888', 'KZ-102', 21_000),
  ];
  for (const { accounts, rows } of [study(pot), analyze(new Town(7).rows), analyze(new Town(5003).rows)]) {
    const ids = [...accounts.keys(), ...rows.map(row => row.id)];
    for (const account of accounts.values()) if (account.notes.length) {
      const { text } = askAbout(account), leaked = ids.find(id => text.includes(id));
      assert.equal(leaked, undefined, `${account.id}: ${text}`);
    }
  }
});

test('ответ нейросети: выдуманный номер счёта видно и посреди фразы, а количество это не номер', () => {
  const rows = [
    pay('2026-11-10 10:00', 'KZ-1', 'KZ-2', 100), pay('2026-11-10 10:40', 'KZ-2', 'KZ-3', 100_000),
    pay('2026-11-10 11:10', 'KZ-3', 'KZ-4', 95_000), pay('2026-11-10 11:40', 'KZ-4', 'KZ-5', 92_000),
  ];
  const question = askAbout(study(rows).accounts.get('KZ-3'));
  assert.deepEqual(checkAnswer('Получил на счёт 95 от клиента [П1]', question).wrong, ['95']);
  assert.deepEqual(checkAnswer('Через счёт 2 перевода прошли', question).wrong, []);
});

test('телепорт: дорога всегда идёт вперёд по времени', () => {
  const at = (time, city, sum) => pay(time, 'A', 'магазин', sum, { channel: 'card', city });
  const rows = [
    ...['02', '03', '05', '06'].map(day => at(`2026-11-${day} 12:00`, 'Актобе', 3000)),
    at('2026-11-10 12:00', 'Шымкент', 30_000), at('2026-11-10 12:20', 'Шымкент', 25_000),
    at('2026-11-10 12:30', 'Актобе', 4000), at('2026-11-10 12:50', 'Шымкент', 26_000),
  ];
  study(rows);
  const [first, second, , last] = reasons(rows.slice(4));
  assert.match(first, /Шымкент → Актобе: \d+ км за 30 минут/);
  assert.match(second, /Шымкент → Актобе: \d+ км за 10 минут/);
  assert.match(last, /Актобе → Шымкент: \d+ км за 20 минут/);
});

test('вопросы владельцу: два списания не превращаются в одно, а один перевод в несколько', () => {
  const rows = ['A', 'B', 'C', 'D'].flatMap((id, i) => [
    pay(`2026-11-10 1${i}:00`, id, 'касса', 500, { channel: 'card' }),
    pay(`2026-11-10 1${i}:05`, id, 'касса', 4500, { channel: 'card' }),
  ]);
  const [first] = explainAccount(study(rows).accounts.get('A')).questions;
  assert.equal(plain(first), 'Это вы 2 раза заплатили 10 ноября, вместе 5 000 ₸?');

  const small = ['Q', 'W', 'E', 'R'].flatMap((id, i) => usualLife(id).concat(
    [0, 1].slice(0, i ? 1 : 2).map(k => pay(`2026-11-1${i + k} 1${k}:00`, id, 'ОДИН', 48_500))));
  const { accounts } = study(small);
  assert.equal(accounts.get('ОДИН').cases[0].kind, 'split');
  assert.doesNotMatch(explainAccount(accounts.get('W')).questions.join(' '), /частями/);
});

test('туда и обратно: пёс называет сумму, которую вернули, а в карточке стоит день самого возврата', () => {
  const people = ['A', 'B', 'C', 'D', 'E'];
  const rows = people.flatMap((id, i) => [
    pay(`2026-11-1${i} 10:00`, 'ЦЕНТР', id, 300_000 + i * 20_000),
    pay(`2026-11-1${i} 15:00`, id, 'ЦЕНТР', Math.round((300_000 + i * 20_000) * 0.97)),
  ]);
  const { cases: [item], accounts } = study(rows), back = total(rows.filter(row => row.to === 'ЦЕНТР'));
  assert.equal(item.kind, 'ring');
  assert.ok(said(alarmText({ item, row: rows.at(-1), trail: rows })).startsWith(
    `5 человек вернули ${plain(back.toLocaleString('ru-RU'))} ₸`));
  assert.match(plain(explainAccount(accounts.get('E')).facts[0].text), /^14 ноября, 15:00\. Вернул/);
});

test('с собранным ушло чуть больше: пёс объясняет, откуда лишнее', () => {
  const income = [90_000, 110_000, 95_000, 105_000, 100_000].map((sum, i) => pay(
    `2026-11-10 1${i}:00`,
    `ч${i}`,
    'СБОР',
    sum));
  const { cases: [item] } = study([...income, pay('2026-11-10 16:00', 'СБОР', 'КОНЕЦ', 515_000)]);
  assert.equal(plain(item.now.text),
    'Судя по файлу, 515 000 ₸ ещё на счёте КОНЕЦ: после этого он ничего не отправлял. '
    + 'Собрали 500 000 ₸, а ещё 15 000 ₸ отправили вместе с ними.');
});

test('криптовалюту купили на часть денег: остальное ещё можно застать', () => {
  const [a, b] = [{ amount: 300_000 }, { amount: 200_000 }], item = { now: { left: 500_000 } };
  assert.equal(stillThere(item, [{ links: [{ row: a }] }]), 200_000);
  assert.equal(stillThere(item, [{ links: [{ row: a }] }, { links: [{ row: a }, { row: b }] }]), 0);
  assert.equal(stillThere(item, []), 500_000);
});

test('старая тревога меняется вместе с файлом и пропадает, когда всё объяснилось', () => {
  const wages = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((id, i) =>
    pay(`2026-11-10 10:0${i}`, 'ФИРМА', id, 180_000 + i * 7000, { age: 900 }));
  const past = usualLife('ФИРМА', 4000).map(row => ({ ...row, age: 890 }));
  const duty = new Duty(past), alarms = new Alarms();
  const step = row => {
    const news = duty.add([row]);
    alarms.refresh(alarm => duty.again(alarm));
    alarms.add(news);
  };
  step(wages[0]);
  assert.equal(alarms.list.length, 1, 'сначала это просто крупный перевод');
  for (const row of wages.slice(1)) step(row);
  assert.equal(alarms.list.length, 0, 'а потом оказалось, что это зарплата');
});

test('номера операций повторились в новом файле: «это свои» к чужим переводам не относится', () => {
  const chain = (day, id) => [476_000, 460_000, 450_000, 440_000].map((sum, i) => ({
    ...pay(`2026-11-${day} 1${i}:00`, `${id}${i}`, `${id}${i + 1}`, sum), id: `T${i}`,
  }));
  const duty = new Duty([]), [alarm] = duty.reread(chain('10', 'A'));
  duty.trust(alarm.item.rows);
  assert.ok(duty.reread(chain('12', 'B')).length, 'файл заменили, а номера операций те же');
});

test('зарплата с нового счёта: суммы чуть ниже круглых попали случайно, это не дробление', () => {
  const sums = [176, 409, 600, 305, 164, 368, 366, 442, 539, 213, 193, 572, 235, 426, 439, 613];
  const rows = sums.map((sum, i) => pay(`2026-11-10 09:${10 + i}`, 'НОВАЯ', `р${i}`, sum * 1000, { age: 9 }));
  assert.ok(!study(rows).kinds.includes('split'));
  const cut = [49_900, 49_800, 49_700, 49_900].map((sum, i) => pay(`2026-11-10 09:${10 + i}`, 'НОВАЯ', `р${i}`, sum, {
    age: 9,
  }));
  assert.ok(study(cut).kinds.includes('split'), 'а здесь все суммы такие');
});

test('ответы сверяем с тем файлом, который сейчас: дописали строку, и она тоже в счёте', () => {
  const rows = new Town(3).rows, answers = readAnswers(
    ['transaction_id,label', ...rows.map((row, i) => `${row.id},${Number(i % 9 === 0)}`)].join('\n'));
  analyze(rows);
  const before = compareOwn(rows.slice(0, -10), answers), after = compareOwn(rows, answers);
  assert.equal(before.unknown, 10);
  assert.equal(after.unknown, 0);
  assert.equal(after.count - before.count, 10);
});

test('три цифры после точки: рядом есть 1500.000, значит и 500.000 это пятьсот', () => {
  const head = 'transaction_id,timestamp,sender_account,receiver_account,amount,channel,city,sender_account_age_days';
  const read = (...sums) => readTransactions(
    [
      head, ...sums.map((sum, i) => `T${i},2026-11-01 12:0${i},A,B,${sum},mobile,Актобе,365`),
    ].join('\n')).rows.map(row => row.amount);
  assert.deepEqual(read('1500.000', '500.000', '75.500'), [1500, 500, 75.5]);
  assert.deepEqual(read('500.000', '1.500.000'), [500_000, 1_500_000]);
  for (const sum of ['100 200 50', "100'000'2", '1 000 00']) assert.equal(parseAmount(sum), null, sum);
  assert.equal(parseAmount('1 250 000,50'), 1_250_000.5);
});

test('номер счёта со скобками по краям: и в окошке, и когда прячем', () => {
  const file = analyze([
    pay('2026-11-10 12:00', '(ACC123) 789', 'ACC123', 5000), pay('2026-11-10 13:00', 'ACC123', 'B-1', 900),
  ]);
  assert.deepEqual(sniff('Счёт (ACC123) 789, проверьте', file).accounts, ['(ACC123) 789']);
  const id = 'KZ 12 34 56 (78)', hidden = splitSecrets(`Со счёта ${id} ушли деньги`, text => text === id);
  assert.deepEqual(hidden.filter(part => part.secret).map(part => part.text), [id]);
});

test('слежка: файл растёт и всё ещё не читается, об этом надо сказать', async () => {
  const heard = [], waits = [];
  let size = 0;
  const handle = { getFile: async () => {
    const bytes = new TextEncoder().encode(`transaction_id,timestamp\n${'T1,2026-11-01\n'.repeat(++size)}`);
    return { size: bytes.length, lastModified: size, arrayBuffer: async () => bytes.buffer };
  } };
  const stop = watchFile(handle, {
    onRows() {}, onTrouble: text => heard.push(text),
    clock: { setTimeout: look => waits.push(look), clearTimeout() {} },
  });
  for (let i = 0; i < 3; i++) { await new Promise(done => { setTimeout(done, 5); }); waits.shift()?.(); }
  stop();
  assert.match(heard[0], /^Не могу прочитать файл/);
});

test('подмена: каждый платил своему, а теперь все на один счёт', () => {
  const clients = [['Аружан', 44_500], ['Болат', 33_000], ['Вера', 33_500], ['Гани', 34_500]];
  const bill = (day, i, [id, sum], to) => pay(`2026-11-${day} 1${i}:00`, id, to, sum);
  const usual = ['02', '09'].flatMap(day => clients.map((client, i) => bill(day, i, client, `поставщик ${i}`)));
  const moved = clients.map((client, i) => bill('16', i, client, 'НОВЫЙ'));
  const further = pay('2026-11-16 18:00', 'НОВЫЙ', 'КОНЕЦ', 142_000);
  const { cases: [item], kinds, accounts } = study([...usual, ...moved, further]);
  assert.deepEqual(kinds, ['swap']);
  assert.equal(plain(item.title), 'Подмена: 4 человека');
  assert.deepEqual(item.rows, [...moved, further]);
  assert.ok(accounts.get('НОВЫЙ').risk.score >= 70 && accounts.get('Вера').victim);

  const move = (list, to) => list.map((client, i) => bill('16', i, client, to));
  assert.deepEqual(study([...usual, ...move(clients.slice(0, 2), 'НОВЫЙ')]).kinds, [], 'двое могли совпасть случайно');
  const same = clients.map(([id]) => [id, 33_000]);
  const circle = ['02', '09'].flatMap(day => same.map((client, i) => bill(day, i, client, `друг ${i}`)));
  assert.ok(!study([...circle, ...move(same, 'НОВЫЙ')]).kinds.includes('swap'), 'складчина: у всех одна и та же сумма');
  const one = ['02', '09'].flatMap(day => clients.map((client, i) => bill(day, i, client, 'садик')));
  assert.ok(
    !study([...one, ...move(clients, 'садик, новый счёт')]).kinds.includes('swap'),
    'получатель у всех один: он сменил банк');
});

test('двойной возврат: покупка и оба возврата стоят в одном деле', () => {
  const bought = [63_000, 132_000, 94_000, 71_500];
  const rows = bought.flatMap((sum, i) => [
    pay(`2026-11-1${i} 10:00`, `покупатель ${i}`, 'МАГАЗИН', sum, { channel: 'card' }),
    pay(`2026-11-1${i} 18:00`, 'МАГАЗИН', `покупатель ${i}`, sum),
    pay(`2026-11-1${i} 18:30`, 'МАГАЗИН', 'СВОЙ', sum),
  ]);
  const { cases: [item], kinds, accounts } = study(rows);
  assert.deepEqual(kinds, ['double']);
  assert.equal(item.rows.length, 12);
  assert.equal(item.amount, total(bought.map(amount => ({ amount }))), 'покупку и первый возврат в сумму не берём');
  assert.equal(plain(item.title), 'Двойной возврат: 4 покупки');
  assert.equal(accounts.get('покупатель 0').role, 'получатель');
  assert.doesNotMatch(explainAccount(accounts.get('покупатель 0')).questions.join(' '), /сразу ушли дальше/);
});

test('под копирку: в сумму дела входит всё, что забрали, и на второй счёт тоже', () => {
  const rows = ['A', 'B', 'C', 'D'].flatMap((id, i) => [
    pay(`2026-11-1${i} 10:00`, id, 'X', 300), pay(`2026-11-1${i} 10:20`, id, 'Y', 200_000),
    pay(`2026-11-1${i} 10:30`, id, 'X', 150_000),
  ]);
  const { cases: [item] } = study(rows);
  assert.equal(item.kind, 'copy');
  assert.equal(item.amount, total(rows));
  assert.ok(item.now.left <= item.amount);
  assert.match(plain(item.story), /всего 601 200 ₸\. Ещё 800 000 ₸ в те же часы ушли от них на счёт Y\./);
});

test('взлом: мелочь для пробы и крупные переводы другим новым людям стоят в одном деле', () => {
  const rows = [
    ...usualLife('ХОЗЯИН', 9000), pay('2026-11-10 16:15', 'ХОЗЯИН', 'X', 210),
    pay('2026-11-10 16:29', 'ХОЗЯИН', 'X', 159_200),
    pay('2026-11-10 16:31', 'ХОЗЯИН', 'Y', 56_900), pay('2026-11-10 16:32', 'ХОЗЯИН', 'Z', 60_800),
  ];
  const { cases: [item], accounts } = study(rows);
  assert.deepEqual(item.rows, rows.slice(4));
  assert.match(item.title, /^Крупные переводы подряд/);
  assert.ok(['X', 'Y', 'Z'].every(id => accounts.get(id).notes.length));
});
