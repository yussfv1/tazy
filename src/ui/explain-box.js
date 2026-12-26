// «Объяснить этот счёт»: черновик под оценкой счёта. У каждого факта стоят операции, на них можно нажать.
import { explainAccount, explainText } from '../core/explain.js';
import { select } from './app.js';
import { el } from './dom.js';

const MAX_LINKS = 6;
let opened = false; // человек открыл черновик, и у следующего счёта он уже открыт

export function explainBox(account) {
  const draft = explainAccount(account), { who, facts, calm, unknown, questions } = draft;
  const copy = el('button', { type: 'button', onclick: async () => {
    const done = await navigator.clipboard.writeText(explainText(draft)).then(() => true, () => false);
    copy.textContent = done ? 'Скопировано' : 'Браузер не дал скопировать';
  } }, 'Скопировать текст');

  return el('details.draft', { open: opened, ontoggle: event => { opened = event.target.open; } },
    el('summary', null, 'Объяснить этот счёт'),
    el('p.draft-mark', null, 'Черновик. Собран только из того, что пёс посчитал. Проверьте перед отправкой.'),
    el('p', null, who),
    list(facts),
    calm.length > 0 && [el('h4', null, 'Что говорит в пользу владельца'), list(calm)],
    unknown && el('p', null, unknown),
    questions.length > 0 && [el('h4', null, 'Что спросить по телефону'), el('ol', null, questions.map(text => el('li', null, text)))],
    copy);
}

const list = facts => el('ul', null, facts.map(({ text, rows }) => el('li', null, text, rows.length > 0 && [' ', links(rows)])));

const links = rows => el('span.draft-links', null,
  rows.slice(0, MAX_LINKS).map((row, i) => [i > 0 && ', ', el('button.link', { type: 'button', onclick: () => select('row', row.id) }, row.id)]),
  rows.length > MAX_LINKS && ` и ещё ${rows.length - MAX_LINKS}`);
