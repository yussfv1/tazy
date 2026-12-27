// Проверка на своих данных: человек даёт файл с правильными ответами, и мы сверяем с ними открытый файл.
import { decodeFile } from '../core/table.js';
import { number } from '../core/words.js';
import { readAnswers } from '../fox/answers.js';
import { compare } from '../fox/check.js';
import { open } from './app.js';
import { onOpen } from './files.js';
import { el } from './dom.js';
import { fact, mistakes } from './mistakes.js';
import { app } from './state.js';

let answers = null;
onOpen(() => { answers = null; }); // ответы были к прежнему файлу

/** Свои размеченные данные: файл с ответами к тому файлу, который сейчас открыт. */
export function ownAnswers(refresh) {
  const input = el('input', { type: 'file', accept: '.csv,text/csv', hidden: true, onchange: async () => {
    const { truth, known, error } = readAnswers(decodeFile(await input.files[0].arrayBuffer()));
    const rows = app.result.rows.filter(row => known.has(row.id));
    const problem = error
      ?? (rows.length ? null : 'Номера операций в ответах не совпали ни с одним переводом из открытого файла.');
    answers = problem ? { problem } : { ...compare(rows, truth), unknown: known.size - rows.length };
    refresh();
  } });
  const show = answers;
  const openRow = row => open('row', row.id);
  return el('section', null,
    el('header.page-head', null, el('h2', null, 'Ваши правильные ответы'),
      el('button', { type: 'button', disabled: !app.result, onclick: () => input.click() }, 'Выбрать файл с ответами'),
      input),
    el('p.hint', null,
      app.result
        ? `Сверим с файлом ${app.file}. Нужны две колонки: transaction_id и пометка 1 или 0.`
        : 'Сначала откройте файл с переводами, потом дайте к нему ответы.'),
    show && (show.problem ? el('p.trouble', { role: 'alert' }, show.problem) : [
      el('dl.facts', null,
        fact(`${number(show.found)} из ${number(show.hidden)}`, 'нашёл'),
        fact(number(show.extra.length), 'ложных тревог')),
      (show.unknown > 0 || show.count < app.result.rows.length)
        && el('p.hint', null, `Сверили ${number(show.count)} из ${number(app.result.rows.length)} переводов файла.`
          + `${show.unknown ? ` Ещё ${number(show.unknown)} из ответов в этом файле нет.` : ''}`),
      el('div.halves', null, mistakes('Пропустил', show.missed, openRow),
        mistakes('Ложные тревоги', show.extra, openRow))]));
}
