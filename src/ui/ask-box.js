// «Спросить нейросеть»: вопрос человек копирует сам, а приложение проверяет ответ. В интернет ничего не уходит.
import { askAbout, checkAnswer } from '../core/ask-ai.js';
import { plural } from '../core/words.js';
import { open } from './app.js';
import { el, fill } from './dom.js';
import { icon } from './icons.js';

const answers = new WeakMap(); // счёт → ответ, который к нему вставили

export function askBox(account) {
  const question = askAbout(account), result = el('div', { role: 'status' });
  const show = text => {
    answers.set(account, text);
    fill(result, text.trim() && answerView(checkAnswer(text, question)));
  };
  const input = el('textarea', { id: 'answer', oninput: event => show(event.target.value) });
  const copy = el('button', { type: 'button', onclick: async () => {
    const done = await navigator.clipboard.writeText(question.text).then(() => true, () => false);
    copy.lastChild.replaceWith(done ? 'Скопировано' : 'Браузер не дал скопировать');
  } }, icon('copy'), 'Скопировать вопрос');
  input.value = answers.get(account) ?? '';
  show(input.value);

  return el('details.ask', { open: Boolean(input.value) },
    el('summary', null, 'Спросить нейросеть'),
    el('p.hint', null,
      'Скопируйте вопрос в ChatGPT, Claude или другую нейросеть, а ответ вставьте сюда. Вместо номеров счетов и переводов в вопросе '
        + 'метки. Само приложение ничего не отправляет.'),
    el('details', null, el('summary', null, 'Что в вопросе'), el('pre', null, question.text)),
    copy,
    el('label', { for: 'answer' }, 'Ответ нейросети'), input, result);
}

function answerView({ parts, wrong, right }) {
  const facts = plural(right, 'число или номер', 'числа и номера', 'чисел и номеров');
  return [
    el('p.answer', null,
      parts.map(part => (
        part.id
          ? el('button.link', { type: 'button', onclick: () => open(part.type, part.id) }, part.id)
          : part.wrong
          ? el('mark', null, part.text)
          : part.text))),
    el(wrong.length ? 'p.trouble' : 'p', null,
      wrong.length ? `Осторожно: ${wrong.map(text => `«${text}»`).join(', ')}. В разборе пса этого нет.`
      : right
        ? `Есть в разборе: ${facts}. Правильно ли они поняты, проверьте сами.`
        : 'В ответе нет ни номеров, ни чисел, поэтому сверить его не с чем.'),
    el('p.hint', null, 'Это черновик нейросети. Решает человек.'),
  ];
}
