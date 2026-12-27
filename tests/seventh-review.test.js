// Седьмой разбор: скорость на большом файле, стык правил про зарплату, отрицания в разговоре, чужая валюта.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { buildLedger } from '../src/core/ledger.js';
import { DAY, MINUTE } from '../src/core/words.js';
import { reply } from '../src/mind/reply.js';
import { byKey, withKey } from '../src/ui/moved.js';
import { pay, study } from './help.js';

const { rows } = readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8'));
const result = analyze(rows);
const WORLD = {
  result, crypto: null, file: 'transactions.csv', now: Date.UTC(2026, 11, 28, 12), subject: { type: 'case', id: 4 },
  marked: [], shown: null,
  watching: false, waiting: 0, above: false, looking: null, hide: false, speaking: false, limit: 70,
  eyes: 'видит только файл transactions.csv',
  can: { watch: true, above: true, hear: true, speak: true, install: false },
};
const ask = (question, world = {}) => {
  const answer = reply(question, { ...WORLD, ...world });
  return { ...answer, say: answer.say.replace(/\s/g, ' ') }; // неразрывные пробелы становятся обычными
};

/** Много счетов с короткой историей: у каждого пёс проверяет, не «Веер» ли это. */
function bigFile(count) {
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const account = () => `A${Math.floor(random() * count / 12)}`;
  return Array.from({ length: count }, (_, i) => ({
    id: `T${i}`, time: Date.UTC(2026, 10, 1) + Math.floor(i / count * 30 * DAY), from: account(), to: account(),
    amount: 1000 + Math.floor(random() ** 4 * 300_000), channel: 'mobile', city: 'Актобе', age: 300,
  }));
}

test('большой файл: втрое больше переводов не занимает в десять раз больше времени', () => {
  const spent = count => {
    const big = bigFile(count), start = performance.now();
    analyze(big);
    return performance.now() - start;
  };
  spent(5000); // разогрев
  const small = spent(10_000), large = spent(30_000);
  assert.ok(large < Math.max(small, 60) * 7, `${Math.round(small)} мс и ${Math.round(large)} мс`);
});

test('заметная сумма без переводов самого счёта та же, что при честном пересчёте', () => {
  const some = bigFile(1500), book = buildLedger(some);
  for (const id of [...book.accounts.keys()].slice(0, 60)) {
    const others = some.filter(row => row.from !== id && !book.get(row.to).shop)
      .map(row => row.amount)
      .sort((a, b) => a - b);
    assert.equal(book.largeWithout(id), others[Math.floor(others.length * 0.75)], id);
  }
});

test('счёту ровно 180 дней: первая зарплата шестнадцати людям это зарплата, а не «Веер»', () => {
  for (const age of [180, 181, 400]) {
    const start = Date.UTC(2026, 10, 10, 15, 30), life = Array.from({ length: 60 }, (_, i) =>
      pay(`2026-11-0${1 + i % 9} 1${i % 9}:0${i % 7}`, `житель ${i % 20}`,
        `житель ${(i * 7 + 3) % 20}`,
        4000 + i * 90));
    const wages = Array.from({ length: 16 }, (_, i) => ({
      ...pay('2026-11-10 15:30', 'фирма', `рабочий ${i}`, 210_000 + i * 13_700, { age }), time: start + i * 90_000,
    }));
    const { kinds } = study([...life, ...wages]);
    assert.deepEqual(kinds, [], `возраст ${age}`);
  }
});

test('бригадир за день заплатил восьми рабочим втрое больше своих обычных переводов: это не «Веер»', () => {
  const past = Array.from({ length: 6 }, (_, i) => pay(`2026-11-0${i + 1} 12:00`, 'бригадир', `друг ${i % 2}`, 25_000));
  const wages = Array.from(
    { length: 8 },
    (_, i) =>
      pay(`2026-11-10 1${Math.floor(i / 2)}:${10 + i % 2 * 25}`, 'бригадир', `рабочий ${i}`, 80_000 + i * 3000));
  assert.deepEqual(study([...past, ...wages]).kinds, []);
});

test('просьба не отмечать ничего не отмечает, даже если дело открыто на экране', () => {
  for (const question of [
    'Не надо ставить отметку на дело 4', 'Не ставь отметку на дело 5', 'Не делай пометку на дело 4', 'Пока не отмечай',
    'Не нужно отмечать дело 4',
  ]) assert.notEqual(ask(question).now?.on ?? null, true, question);
  assert.equal(ask('Не открывай отчёт').topic, 'refrain');
  assert.equal(ask('Отметь дело 4, чтобы не забыть').now.what, 'mark');
});

test('группы и дела с таким номером нет: пёс так и говорит, а открытое дело не трогает', () => {
  for (const question of ['Отметь группу 99 для проверки', 'Покажи группу 99', 'Отметь дело 99']) {
    const { topic, now, say } = ask(question);
    assert.equal(topic, 'missing', question);
    assert.equal(now, null);
    assert.match(say, /99/);
  }
});

test('спросили, когда пёс лает: порог не меняется. Попросили лаять иначе: меняется', () => {
  for (const question of [
    'Когда ты лаешь, при риске 90?', 'А если риск 90, ты лаешь?', 'Зачем лаять при риске 90?',
    'При риске 90 будешь лаять?',
  ]) {
    const { now, say } = ask(question);
    assert.equal(now, null, question);
    assert.match(say, /от 70. При 90 залаю/);
  }
  for (const [question, value] of [
    ['Лай при риске 90', 90], ['Можешь лаять от 80?', 80], ['Поставь порог 60', 60], ['Лай, если риск от 75', 75],
  ])
    assert.deepEqual(ask(question).now, { what: 'limit', value }, question);
});

test('открыли дело по просьбе: дальше «он» это уже это дело, а не счёт из прошлого вопроса', () => {
  const { subject } = ask('Покажи дело 6', { subject: { type: 'account', id: 'ACC0056' } });
  assert.deepEqual(subject, { type: 'case', id: 6 });
  assert.match(ask('это точно мошенник?', { subject }).say, /Наверняка сказать нельзя. Риск \d+ из 100/);
  assert.equal(ask('а сколько денег можно ещё спасти?', { subject }).topic, 'where');
});

test('«сравни два счёта» и «сколько ночью в городе» пёс понимает по-своему, а не отвечает про всё сразу', () => {
  assert.match(ask('сравни ACC0148 и ACC0162').say, /^Риск у ACC0148 85 из 100, это посредник. У ACC0162 85/);
  assert.match(ask('кто опаснее ACC0148 или ACC0002').say, /У ACC0002 18, это обычный счёт/);
  assert.match(ask('связаны ли ACC0148 и ACC0162').say, /^Да, связаны/);
  const night = rows.filter(row =>
    row.city === 'Актобе'
      && row.risk.score >= 70
      && (new Date(row.time).getUTCHours() >= 23 || new Date(row.time).getUTCHours() < 6));
  assert.match(
    ask('сколько подозрительных переводов ночью в Актобе?').say,
    new RegExp(`город Актобе: ${night.length} опасных`));
});

test('спросили про дела: отвечаем делами. Назвали дело или счёт: отвечаем про них', () => {
  const [worst] = result.cases;
  assert.deepEqual(ask('назови три самых опасных дела').subject, { type: 'case', id: worst.number });
  assert.equal(ask('кто самый опасный?', { subject: null }).subject.type, 'account');
  assert.deepEqual(ask('кто главный в деле 4').subject, { type: 'case', id: 4 });
  assert.equal(ask('какой риск у перевода T000743').topic, 'why');
  assert.deepEqual(ask('почему ACC0162 посредник').subject, { type: 'account', id: 'ACC0162' });
});

test('числа в ответе «чем ты лучше обычных правил» те же, что в описании проекта', () => {
  const [, found, extra] = /находят ([\d,]+)% и зря тревожат (\d+) раз/.exec(
    ask('чем ты лучше обычных правил').more.join(' '));
  const line = readFileSync(new URL('../docs/pdf.md', import.meta.url), 'utf8')
    .split('\n')
    .find(one => one.includes('Те же города, шесть простых правил'));
  assert.ok(line.includes(`${found}%`) && line.includes(extra), line);
});

test('«между 100 и 200 тысяч» это суммы, а «между двумя счетами» это счета', () => {
  const count = rows.filter(row => row.amount >= 100_000 && row.amount <= 200_000).length;
  for (const question of [
    'переводы между 100 и 200 тысяч', 'переводы между 100 000 и 200 000', 'переводы между 100 000 и 200 тысяч',
  ])
    assert.match(ask(question).say, new RegExp(`От 100 000 ₸, до 200 000 ₸: ${count} `, 'i'), question);
  assert.equal(ask('переводы между ACC0148 и ACC0162').topic, 'pair');
});

test('отмеченные кошельки пёс тоже считает', () => {
  assert.match(ask('Что я отметил?', { coins: 1 }).say, /отмечено: 1, из них 1 кошелёк/);
  assert.match(ask('Что я отметил?').say, /ничего не отметили/);
});

test('кнопка «Назад» не путает дела двух файлов, где операции пронумерованы одинаково', () => {
  const [item] = result.cases, target = withKey({ type: 'case', id: item.number }, item);
  const other = analyze(rows.map(row => ({
    ...row, from: `B${row.from}`, to: `B${row.to}`, time: row.time + 40 * MINUTE,
  })));
  assert.equal(byKey(target, result).id, item.number);
  assert.equal(byKey(target, other).id, null);
  const [group] = result.groups, both = withKey({ type: 'group', id: group.number }, group);
  assert.equal(byKey(both, result).id, group.number);
  assert.equal(byKey(both, other).id, null);
});

test('доллары не становятся тенге: такие строки пёс пропускает и называет причину', () => {
  const head = 'transaction_id,timestamp,sender_account,receiver_account,amount,currency\n';
  const line = (id, currency) => `${id},2026-11-10 12:00:00,A,B,250000,${currency}\n`;
  const read = readTransactions(head + line('T1', 'KZT') + line('T2', 'USD') + line('T3', '₸') + line('T4', ''));
  assert.deepEqual(read.rows.map(({ id }) => id), ['T1', 'T3', 'T4']);
  assert.match(read.problems[0].text, /T2: сумма в валюте «USD», а пёс считает только в тенге/);
  assert.deepEqual(read.absent, ['channel', 'city', 'sender_account_age_days']);
});
