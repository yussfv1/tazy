// Вопрос поверх экрана. Ответ это id нажатой кнопки или пустая строка, если человек передумал.
import { el } from './dom.js';

/** answers: [{ id, title, main }] */
export const ask = (title, text, answers) => new Promise(done => {
  const box = el('dialog.question',
    { 'aria-labelledby': 'question', onclose: () => { box.remove(); done(box.returnValue); } },
    el('h2', { id: 'question' }, title), el('p', null, text),
    el('footer', null,
      answers.map(({ id, title: name, main }) => el('button',
        { type: 'button', class: main ? 'main' : '', onclick: () => box.close(id) },
        name))));
  document.body.append(box);
  box.showModal();
});
