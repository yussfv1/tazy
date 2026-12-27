// Вторая часть обучения: знакомимся с псом. Его можно спросить, поставить поверх окон и оставить сторожить.
import { canStandAbove } from '../dog/above.js';
import { canHear } from '../dog/ears.js';
import { go } from '../ui/app.js';
import { chat, closeChat, openChat } from '../ui/chat.js';
import { askDog, talk } from '../ui/chat-talk.js';
import { narrow } from '../ui/dom.js';
import { post } from '../ui/desk.js';
import { stand } from '../ui/post.js';
import { ending } from './steps.js';

/** own: у человека был открыт свой файл, после обучения он вернётся. */
export function dogLesson({ own }) {
  let said = 0, stood = false; // сколько реплик уже было в разговоре и стоял ли пёс поверх окон до этого шага
  const show = tab => () => { closeChat(); go(tab); };

  return [
    {
      title: 'Всё опасное сразу', text: 'Раздел «Опасные» собирает весь высокий риск в одном месте. Начните с этих дел: деньги ещё на счёте.',
      target: '.danger .urgent', before: show('danger'),
    },
    {
      title: 'Спросите пса', text: 'Не нашли, что искали? Спросите словами, как человека.', task: 'Откройте разговор',
      target: narrow() ? '[data-tour=ask-phone]' : '[data-tour=ask]', before: closeChat, done: () => chat.open, act: openChat,
    },
    {
      title: 'О чём угодно', text: 'Про счёт, про день, про банк и мошенников, про само приложение. Отвечает по вашему файлу и без интернета.',
      task: 'Нажмите на любой вопрос',
      target: '.chat-hints', before: () => { openChat(); said = talk.messages.length; }, done: () => talk.messages.length > said,
      act: () => askDog('С чего начать?'),
    },
    canHear() && {
      title: 'Или скажите вслух',
      text: 'Нажмите на микрофон внизу и говорите, пёс ответит голосом. Сначала он спросит разрешение, а сам никогда не подслушивает.',
      target: narrow() ? '.chat-ask' : '#chat', before: openChat,
    },
    canStandAbove() ? {
      title: 'Пёс на вашем экране',
      text: 'Он сядет поверх всех программ. Свернёте приложение, а он останется и залает на опасный перевод. Спросить его можно прямо там.',
      task: 'Поставьте его на экран',
      target: '[data-tour=stand]', act: () => document.querySelector('[data-tour=stand]').click(),
      before: () => { show('dog')(); stood = post.above; if (stood) stand(false); },
      done: () => { stood &&= post.above; return post.above && !stood; },
    } : {
      title: 'Пёс на дежурстве', text: 'Здесь он проверяет новые переводы. А на компьютере, в Chrome и Edge, встаёт прямо поверх всех окон.',
      target: '[data-tour=kennel]', alone: true, before: show('dog'),
    },
    {
      title: 'Без спроса ни шагу',
      text: 'Слушать, смотреть на окно, присылать уведомления: всё это пёс начнёт, только если вы включите. А ваш файл не уходит с компьютера.',
      target: '[data-tour=rights]', before: show('dog'),
    },
    {
      title: 'Сторож без браузера',
      text: 'Запустите его, и пёс сядет прямо на рабочий стол, без окна. Приложение можно закрыть: опасный перевод он заметит и напишет вам письмо.',
      target: '[data-tour=night]', before: show('dog'),
    },
    {
      title: 'Вы всё умеете', pose: 'stand', before: show('cases'), ...ending({ own }),
    },
  ].filter(Boolean);
}
