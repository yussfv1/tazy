// Вопрос нейросети: без личных номеров. Ответ: всё, чего пёс не считал, должно быть видно.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askAbout, checkAnswer } from '../src/core/ask-ai.js';
import { pay, study } from './help.js';

const chain = [
  pay('2026-11-10 10:00', 'KZ-100200', 'KZ-300400', 100_000), pay('2026-11-10 10:40', 'KZ-300400', 'KZ-500600', 95_000),
  pay('2026-11-10 11:10', 'KZ-500600', 'KZ-700800', 92_000, { channel: 'atm' }),
];
const { accounts } = study(chain), question = askAbout(accounts.get('KZ-300400'));

test('в вопросе нет ни одного настоящего номера, только метки', () => {
  assert.doesNotMatch(question.text, /KZ-\d/);
  for (const { id } of chain) assert.ok(!question.text.includes(id), id);
  assert.match(question.text, /\[С1\]: посредник/);
  assert.match(question.text, /\[П1\] \[П2\]/);
  assert.deepEqual(question.marks.get('С1'), { type: 'account', id: 'KZ-300400' });
  assert.deepEqual(question.marks.get('П1'), { type: 'row', id: chain[0].id });
});

test('хороший ответ: метки становятся номерами, лишнего нет', () => {
  const { parts, wrong, right } = checkAnswer(
    'На счёт [С1] пришло 100 000 ₸ [П1], и 95% ушло дальше [P2]. Это 2 перевода.',
    question);
  assert.deepEqual(wrong, []);
  assert.equal(right, 5);
  assert.deepEqual(parts.filter(part => part.id).map(part => part.id), ['KZ-300400', chain[0].id, chain[1].id]);
  assert.equal(
    parts.map(part => part.text).join(''),
    `На счёт KZ-300400 пришло 100 000 ₸ ${chain[0].id}, и 95% ушло дальше ${chain[1].id}. Это 2 перевода.`);
});

test('выдуманное видно: чужая сумма, несуществующий перевод и обвинение', () => {
  const { wrong } = checkAnswer(
    'Владелец виновен: мошенник получил 350 000 ₸ [П9], счёт надо заблокировать.',
    question);
  assert.deepEqual(wrong, ['виновен', 'мошенник', '350 000 ₸', 'П9', 'заблокировать']);
});

test('номер счёта из одной цифры не портит числа в вопросе', () => {
  const rows = [
    pay('2026-11-10 10:00', '1', '2', 100_000), pay('2026-11-10 10:40', '2', '3', 95_000),
    pay('2026-11-10 11:10', '3', '4', 92_000),
  ];
  const { text } = askAbout(study(rows).accounts.get('2'));
  assert.match(text, /100 000 ₸/);
  assert.match(text, /95%/);
});
