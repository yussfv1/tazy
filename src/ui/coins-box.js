// Второй файл на экране «Данные»: переводы на крипто-кошельки. Он необязательный и оценки не меняет.
import { aboutCoins } from '../crypto/words.js';
import { COIN_COLUMNS } from '../crypto/read.js';
import { decodeFile } from '../core/csv.js';
import { plural } from '../core/words.js';
import { app, forgetCoins, go, openCoins, openCoinsExample } from './app.js';
import { el } from './dom.js';

export function coinsBox() {
  const { crypto } = app;
  const inside = !crypto ? invitation() : crypto.error ? failure(crypto) : loaded(crypto);
  return el('section.coins', { 'aria-label': 'Крипто-переводы' }, inside);
}

const invitation = () => [
  el('p', null,
    el('strong', null, 'Куда деньги ушли из банка? '),
    'Добавьте вторым файлом переводы на крипто-кошельки, и пёс поищет, где след продолжается.'),
  el('div.actions', null,
    coinsButton('Добавить кошельки'),
    el('button.link', { type: 'button', onclick: openCoinsExample, title: 'Учебный файл: его придумали мы' }, 'Открыть пример')),
];

function failure({ file, error, problems }) {
  return [
    el('div', { role: 'alert' }, el('p', null, el('strong', null, `Не получилось открыть ${file}. `), error),
      problems.map(({ line, text }) => el('p.hint', null, `Строка ${line}: ${text}`)),
      el('p.hint', null, 'Нужны три колонки: ',
        COIN_COLUMNS.map(({ key, title }, i) => [i > 0 && ', ', el('code', null, key), ` (${title.toLowerCase()})`]), '.')),
    el('div.actions', null, coinsButton('Выбрать другой файл'), el('button.link', { type: 'button', onclick: forgetCoins }, 'Убрать')),
  ];
}

function loaded(crypto) {
  const { size, found } = aboutCoins(crypto, app.result.rows), [first] = crypto.wallets;
  return [
    el('p', null, el('strong', null, `${crypto.file}: `), `${size}. ${found}`,
      crypto.problemCount > 0 && ` Не прочитал ${plural(crypto.problemCount, 'строку', 'строки', 'строк')}.`,
      crypto.example && el('span.hint', null, ' Файл учебный, его придумали мы.')),
    el('div.actions', null,
      first && el('button', { type: 'button', onclick: () => go('risks', { selected: { type: 'wallet', id: first.id } }) }, 'Смотреть кошельки'),
      el('button.link', { type: 'button', onclick: forgetCoins }, 'Убрать этот файл')),
  ];
}

function coinsButton(title) {
  const input = el('input', { type: 'file', accept: '.csv,text/csv', hidden: true, onchange: async () => {
    const [file] = input.files;
    if (file) openCoins(decodeFile(await file.arrayBuffer()), file.name);
  } });
  return el('span', null, el('button', { type: 'button', onclick: () => input.click() }, title), input);
}
