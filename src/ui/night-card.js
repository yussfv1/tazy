// «Ночной сторож» на «Дежурстве»: пёс без браузера. Сайт сам его запустить не может, поэтому показываем человеку, как это сделать.
import { copy } from './chat-do.js';
import { el } from './dom.js';
import { icon } from './icons.js';
import { post } from './desk.js';

// В Windows PowerShell часто не даёт запустить npm, а файл guard.cmd работает всегда
const COMMAND = /Macintosh|X11/.test(navigator.userAgent) ? 'npm run guard' : '.\\guard.cmd';

export function nightCard() {
  const button = el(
    'button', { type: 'button', onclick: async () => { button.lastChild.textContent = await copy(COMMAND); } }, icon('copy'),
    el('span', null, 'Скопировать')
  );
  return el('section.night', { 'data-tour': 'night' }, el('h2', null, 'Ночной сторож'),
    el('p', null, 'Сторожит, когда приложение закрыто. Пёс сидит прямо на рабочем столе, без окна, а об опасном переводе пишет вам на почту.'),
    post.night ? el('p.hint', null, 'Сейчас он на посту и сам открыл это приложение. Закроете вкладку, а он продолжит.') : [
      el('div.command', null, el('code', null, COMMAND), button),
      el('p.hint', null, 'Работает на компьютере. Наберите команду в папке приложения, а в Windows можно просто дважды щёлкнуть там по '
        + 'файлу guard.cmd. Пароль от почты он нигде не хранит.'),
      !/Macintosh|X11/.test(navigator.userAgent) && el('p.hint', null, 'Нужен только пёс на столе, без окна и без слежки? Дважды щёлкните там же по '
        + 'файлу desk.cmd.')]);
}
