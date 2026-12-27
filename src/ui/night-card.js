// «Ночной сторож» на «Дежурстве»: пёс без браузера. Сайт сам его запустить не может, поэтому показываем человеку, как это сделать.
import { copy } from './chat-do.js';
import { el } from './dom.js';
import { icon } from './icons.js';
import { post } from './desk.js';

const COMMAND = 'npm run guard';

export function nightCard() {
  const button = el(
    'button', { type: 'button', onclick: async () => { button.lastChild.textContent = await copy(COMMAND); } }, icon('copy'),
    el('span', null, 'Скопировать')
  );
  return el('section.night', { 'data-tour': 'night' }, el('h2', null, 'Ночной сторож'),
    el('p', null, 'Сторожит, когда приложение закрыто. Пёс сидит прямо на рабочем столе, без окна, а об опасном переводе пишет вам на почту.'),
    post.night ? el('p.hint', null, 'Сейчас он на посту и сам открыл это приложение. Закроете вкладку, а он продолжит.') : [
      el('div.command', null, el('code', null, COMMAND), button),
      el('p.hint', null, 'Работает на компьютере. Наберите команду в папке приложения или дважды щёлкните там файл guard.cmd. Пароль от '
        + 'почты он нигде не хранит.')]);
}
