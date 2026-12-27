// Список «Кошельки» на экране «Дела». Он появляется из второго файла: переводов на крипто-кошельки. Оценки этот
// файл не меняет.
import { decodeFile } from '../core/table.js';
import { plural } from '../core/words.js';
import { COIN_COLUMNS } from '../crypto/read.js';
import { aboutCoins } from '../crypto/words.js';
import { forgetCoins, openCoinsExample, openCoinsText } from './files.js';
import { app } from './state.js';
import { el } from './dom.js';

export function chooseCoins() {
  const input = el('input', { type: 'file', accept: '.csv,text/csv', onchange: async () => {
    const [file] = input.files;
    if (file) openCoinsText(decodeFile(await file.arrayBuffer()), file.name);
  } });
  input.click();
}

/** Что написать в списке, кроме самих кошельков: приглашение, ошибка или итог. */
export function coinsBox() {
  const { crypto } = app;
  return el('div.coins', null, !crypto ? invitation() : crypto.error ? failure(crypto) : loaded(crypto));
}

const invitation = () => [
  el('h3', null, 'Куда деньги ушли из банка?'),
  el('p', null, 'Добавьте файл с переводами на крипто-кошельки, и пёс поищет, где след продолжается.'),
  el('button', { type: 'button', onclick: chooseCoins }, 'Добавить кошельки'),
  el('button.link', { type: 'button', onclick: openCoinsExample }, 'Взять учебный пример'),
];

const failure = ({ file, error, problems }) => [
  el('div', { role: 'alert' },
    el('h3', null, `${file} не открылся`), el('p', null, error),
    problems.map(({ line, text }) => el('p.hint', null, `Строка ${line}: ${text}`)),
    el('p.hint', null, 'Нужны колонки: ',
      COIN_COLUMNS.map(({ key }, i) => [i > 0 && ', ', el('code', null, key)]),
      '.')),
  el('button', { type: 'button', onclick: chooseCoins }, 'Выбрать другой файл'),
  el('button.link', { type: 'button', onclick: forgetCoins }, 'Убрать'),
];

function loaded(crypto) {
  const { size, found } = aboutCoins(crypto, app.result.rows);
  return [
    el('p.hint', null, `${crypto.file}: ${size}. ${found}`,
      crypto.problemCount > 0 && ` Не прочитал ${plural(crypto.problemCount, 'строку', 'строки', 'строк')}.`,
      crypto.example && ' Файл учебный, его придумали мы.'),
    el('button.link', { type: 'button', onclick: forgetCoins }, 'Убрать этот файл'),
  ];
}
