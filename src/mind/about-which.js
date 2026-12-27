// «Кто посредники?», «какие счета новые?», «покажи средний риск»: просят не самых опасных, а только таких.
// Нейросеть путает эти вопросы с «кто самый опасный», поэтому узнаём их по словам.
import { NOSE } from '../core/nose.js';
import { ROLES } from '../core/roles.js';
import { LEVELS } from '../core/score.js';
import { people, plural, transfers } from '../core/words.js';
import { accounts, button, byRisk, cards, risky } from './cards.js';

const ACCOUNT = 'сч[её]т\\p{L}*', FRESH = '(?:нов|молод|свеж)(?:ый|ые|ого|ых|енький|енькие)';
const WHICH = {
  // «дропы» и «дроппера», но не «дропперство» и не «стал дропом»
  between: new RegExp(
    `(?<!\\p{L})(?:посредник|дроп(?:пер)?(?:ы|а|ов)?(?!\\p{L})|транзитн\\p{L}+ ${ACCOUNT}|${ACCOUNT} (?:\\p{L}+ )?транзитн)`, 'iu'),
  fresh: new RegExp(`(?<!\\p{L})(?:${FRESH} ${ACCOUNT}|${ACCOUNT} (?:\\p{L}+ )?(?:${FRESH}|недавно)|недавно (?:откры|зав[её]л))`, 'iu'),
  middle: /(?<!\p{L})средн\p{L}+ (?:уров\p{L}+ )?(?:риск|опасн)|риск\p{L}* средн/iu,
  calm: /(?<!\p{L})низк\p{L}+ (?:уров\p{L}+ )?(?:риск|опасн)|риск\p{L}* низк/iu,
};
/** «Кто такой дроп», «зачем нужны посредники», «меня сделали дропом»: спросили о слове или о себе, а не о файле. */
const OTHER = new RegExp(
  '(?<!\\p{L})(?:что (?:это )?(?:такое|такие|значит|за)|кто (?:это|так\\p{L}+)|это (?:кто|что)|как|зачем|почему|чем|что (?:будет|грозит)'
  + '|я|меня|мной|мо\\p{L}|общ\\p{L}+|ещ[её]|эт(?:от|и|их|им)|назыв\\p{L}+|слово'
  + '|наказ\\p{L}+|ответств\\p{L}+|стат\\p{L}+|срок|штраф)(?!\\p{L})', 'iu');
const ASKS = /(?<!\p{L})(?:покаж|пока[зж]|найди|найти|назови|выведи|перечисли|дай|кто|кого|где|как(?:ой|ая|ие|их)|сколько|список|есть|у кого)/iu;

/** Каких просят показать. null: спросили о другом. Без просьбы понимаем только совсем короткое: «транзитные счета». */
export function whichOf(text) {
  if (OTHER.test(text) || (!ASKS.test(text) && text.trim().split(/\s+/).length > 2)) return null;
  return Object.keys(WHICH).find(kind => WHICH[kind].test(text)) ?? null;
}

export const ABOUT_WHICH = {
  between({ result }) {
    const list = [...result.accounts.values()].filter(({ id, cases }) => cases.some(({ roles }) => roles[id] === ROLES.transit)).sort(byRisk);
    if (!list.length) return { say: 'Посредников в этом файле я не нашёл.', chips: ['Что нашлось в файле?'] };
    return {
      say: `На посредников похожи владельцы ${plural(list.length, 'счёта', 'счетов', 'счетов')}: деньги пришли и почти сразу ушли дальше.`,
      more: ['Такие счета ещё называют транзитными. Отдал ли человек свою карту сам, по таблице не видно, поэтому сначала спросите.'],
      items: cards('account', list), chips: ['Кто такой дроппер?', 'Есть связанные дела?', 'Какие счета новые?'],
    };
  },

  fresh({ result }) {
    const known = [...result.accounts.values()].filter(({ age }) => age !== null), days = NOSE.small.newAccountDays;
    const list = known.filter(({ age }) => age < days).sort(byRisk), bad = list.filter(risky).length;
    if (!known.length) return { say: 'Возраст счетов в этом файле не записан.', chips: ['Кто самый опасный?'] };
    if (!list.length) return { say: `Счетов моложе ${days} дней в файле нет.`, chips: ['Кто самый опасный?'] };
    return {
      say: `Моложе ${days} дней здесь ${accounts(list.length)}, высокий риск ${bad ? `у ${bad} из них` : 'не стоит ни у одного'}.`,
      more: [
        'Сам по себе новый счёт ничего не значит, и за один возраст высокий риск я не ставлю.',
        known.length < result.accounts.size && 'Возраст в таблице есть только у того, кто отправлял деньги. Про остальных я не знаю.',
      ],
      items: cards('account', list), chips: ['Кто посредники?', 'Как ты считаешь риск?'],
    };
  },

  middle(world) {
    const { rows, list, say } = levelAnswer('medium', world.result), hurt = list.filter(({ victim }) => victim).length;
    return {
      say, more: [
        hurt > 0 && `Из владельцев этих счетов могли пострадать ${people(hurt)}. Им лучше позвонить.`,
        'Тревогу такой риск не поднимает: странность есть, но её мало.',
      ],
      items: [...cards('row', rows), ...cards('account', list)], chips: ['Кто мог пострадать?', 'Покажи опасные переводы'],
    };
  },

  calm: ({ result }) => ({
    say: levelAnswer('low', result).say, more: ['Они выглядят обычно, проверять их не нужно.'],
    buttons: [button('Все переводы', 'go', { tab: 'rows' })], chips: ['Покажи опасные переводы', 'Как ты считаешь риск?'],
  }),
};

/** «Средний риск это от 40 до 69. Таких переводов 5, а счетов 43». */
function levelAnswer(id, result) {
  const at = LEVELS.findIndex(level => level.id === id), { from, name } = LEVELS[at], same = ({ risk }) => risk.level.id === id;
  const rows = result.rows.filter(same).sort(byRisk), list = [...result.accounts.values()].filter(same).sort(byRisk);
  const title = `${name[0].toUpperCase()}${name.slice(1)}`;
  return {
    rows, list,
    say: `${title} риск это от ${from} до ${LEVELS[at - 1].from - 1}. Такой он у ${rowsOf(rows.length)} и ${ofAccounts(list.length)}.`,
  };
}
const rowsOf = count => plural(count, 'перевода', 'переводов', 'переводов');
const ofAccounts = count => plural(count, 'счёта', 'счетов', 'счетов');
