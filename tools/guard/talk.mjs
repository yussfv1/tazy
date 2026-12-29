// Разговор с псом на рабочем столе. Думает тот же «мозг», что и в приложении, поэтому открывать браузер для ответа не нужно.
import { splitSecrets, isNumber } from '../../src/dog/talk.js';
import { reply } from '../../src/mind/reply.js';
import { MINUTE } from '../../src/core/words.js';

const READ = { least: 14_000, letter: 90 }; // сколько ответ стоит на столе, мс
const MOST = 2; // столько подсказок помещается в облачко

/** resultNow() отдаёт разбор таблицы или null. Возвращает функцию: вопрос → слова для облачка. */
export function talker(resultNow) {
  let last = null, subject = null, turn = 0;
  return question => {
    const now = new Date(), result = resultNow();
    const answer = reply(question.trim().slice(0, 300), {
      result, crypto: null, file: null, now: now.getTime() - now.getTimezoneOffset() * MINUTE, subject, marked: [], shown: null, last, turn,
      watching: false, waiting: 0, looking: null, above: true, hide: false, speaking: false, limit: 70, eyes: 'видит только свою таблицу',
      can: { watch: false, above: true, hear: false, speak: false, install: false },
    });
    last = answer;
    subject = answer.subject ?? subject;
    turn++;
    // нажать на столе можно не всё: дела, карточки и настройки открываются в приложении
    const inside = answer.now || answer.buttons.length > 0 || answer.items.length > 0;
    return {
      kind: 'say', pose: 'sit', title: answer.say, text: answer.more[0] ?? '', ms: READ.least + answer.say.length * READ.letter, aloud: answer.say,
      ids: text => splitSecrets(text, word => isNumber(word, result)).map(part => ({ text: part.text, id: Boolean(part.secret) && !part.text.endsWith('₸') })),
      buttons: [
        ...answer.chips.slice(0, MOST).map(chip => ({ word: `ask:${chip}`, title: chip })),
        ...(inside ? [{ word: 'app', title: 'Открыть приложение' }] : []),
      ],
    };
  };
}
