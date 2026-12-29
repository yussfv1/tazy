// Разговор с псом: вопрос → ответ. Нейросеть решает, о чём спросили, а слова и числа собираем из разбора файла.
// Про экран здесь ничего нет, поэтому один и тот же ответ читают чат, облачко в окошке пса и голос.
import { ABOUT_APP } from './about-app.js';
import { ABOUT_BANK } from './about-bank.js';
import { ABOUT_FILE, itemOf } from './about-file.js';
import { ABOUT_LIFE, smallTalk } from './about-life.js';
import { ABOUT_MOST, COMPARE } from './about-most.js';
import { ABOUT_ONE } from './about-one.js';
import { ABOUT_ROWS } from './about-rows.js';
import { ABOUT_WHICH, whichOf } from './about-which.js';
import { NOTHING, askedAbout } from './asked.js';
import { button } from './cards.js';
import { inTurn } from './in-turn.js';
import { guess, isNoise, unpack } from './net.js';
import { digits } from './numbers.js';
import { plainTalk } from './slang.js';
import { NET } from './weights.js';

const SURE = 0.3;    // уверена меньше: сначала смотрим, назвали ли счёт, день или город
const HINT = 0.12;   // такую тему ещё предложим кнопкой, если не поняли
const HELLO = new RegExp(
  '^(?:(?:приветик|привет|прив|здравствуйте|здравствуй|здрасьте|здарова|дарова|хай|салем|сәлем|салам|добрый день|добрый вечер|доброе утро'
  + '|как дела|как жизнь|как сам|как ты)(?!\\p{L})[\\s,.!?]*(?:(?:тазы|бро|братан|друг|дружище|пёс|пёсик)(?!\\p{L})[\\s,.!?]*)*)+', 'iu');
const HOW_ARE = /(?<!\p{L})как (?:дела|жизнь|сам|ты)(?!\p{L})/iu;
const ANSWERS = { ...ABOUT_FILE, ...ABOUT_ROWS, ...ABOUT_MOST, ...ABOUT_ONE, ...ABOUT_APP, ...ABOUT_BANK, ...ABOUT_WHICH, ...ABOUT_LIFE };
const NEED_FILE = new Set([
  ...Object.keys(ABOUT_FILE), ...Object.keys(ABOUT_ROWS), ...Object.keys(ABOUT_MOST), ...Object.keys(ABOUT_ONE),
  ...Object.keys(ABOUT_WHICH),
]);
const ONE = new Set(Object.keys(ABOUT_ONE)), LISTS = new Set(['danger', 'biggest', 'night', 'cash', 'city', 'date']);
// просят лаять чаще или реже, а не спрашивают про оценку
const LOUD = /ла[йяе]|гав|трево|буди|беспоко|порог|планк|чувствит|границ|сигнал/;

// «не отмечай», «сними отметку» и другие просьбы чего-то не делать
const NOT = /(?<!\p{L})(?:не (?:(?:надо|нужно|стоит) )?(?:\p{L}+ )?(?:отмеча|помеча|добавля|открыва|пуска|запуска|показыва|пиш|писать|меня|измен|поменя|трога|став|поднима|опуска|сниж|повыш)|(?:сними|снять|убери|убрать|отмени) )/u;
const NO_MARK = /(?<!\p{L})не (?:(?:надо|нужно|стоит) )?(?:став\p{L}*|дела\p{L}+) (?:\p{L}+ )?(?:отмет|помет)/u;
const MARKS = /(?:отмет|отмеч|помет|помеч|отч[её]т)/;
const DOES = new Set(['mark', 'open', 'run', 'letter', 'danger', 'report', 'limit']);
// просят спрятать или показать числа, а сеть слышит здесь «перестань» и думает про голос
const COVER = /(?:показыва|прят|пряч|скры)\p{L}* (?:\p{L}+ )?(?:сумм|цифр|номер|числ)/u;

/** Как спросить о каждой теме. Эти же слова стоят на кнопках, когда пёс не уверен. */
export const QUESTIONS = {
  today: 'Что нового сегодня?', summary: 'Что нашлось в файле?', danger: 'Покажи опасные переводы',
  first: 'С чего начать?',
  why: 'Почему такой риск?', about: 'Расскажи об этом подробнее',
  where: 'Где сейчас деньги?', todo: 'Что с ним делать?', call: 'О чём спросить владельца?',
  victims: 'Кто мог пострадать?',
  between: 'Кто посредники?', fresh: 'Какие счета новые?', middle: 'У кого средний риск?',
  top: 'Кто самый опасный?', groups: 'Есть связанные дела?',
  wallets: 'Ушли ли деньги в крипту?', biggest: 'Самый крупный перевод', night: 'Что было ночью?',
  cash: 'Кто снимал наличные?',
  kinds: 'Какие схемы нашлись?', city: 'В каком городе больше опасных?',
  leaders: 'Кто получил больше всех?', way: 'Чем чаще платят?', hours: 'В какие часы больше опасных?',
  banks: 'Какие банки в файле?',
  power: 'Можешь перевести деньги?', price: 'Это бесплатно?',
  date: 'Самый опасный день', count: 'Сколько всего переводов?', marked: 'Что я отметил?',
  next: 'Сколько времени осталось?',
  safe: 'Можно ли доверять этому счёту?', open: 'Открой это дело',
  run: 'Пусти пса по следу', mark: 'Отметь это для проверки', letter: 'Напиши письмо об этом', more: 'Покажи ещё',
  who: 'Что ты умеешь?',
  mood: 'Как дела?', ai: 'Ты искусственный интеллект?',
  wrong: 'Ты ошибся', duty: 'Как включить дежурство?', above: 'Как поставить тебя поверх окон?', hush: 'Отвечай вслух',
  hide: 'Спрячь суммы', joke: 'Расскажи шутку', simple: 'Объясни проще', bored: 'Мне скучно', chat: 'Давай поболтаем',
  forget: 'Забудь всё', tour: 'Как пользоваться приложением?',
  report: 'Сделай отчёт', file: 'Как открыть свой файл?', install: 'Как установить приложение на телефон?',
  parts: 'Какие есть разделы?',
  risk: 'Как ты считаешь риск?', voice: 'Можно спросить тебя голосом?',
  privacy: 'Мои данные куда-нибудь уходят?', mail: 'Ты работаешь ночью?', accuracy: 'Насколько ты точный?',
  fox: 'Кто такая лиса?',
  tazy: 'Почему тебя зовут Тазы?', connect: 'Можно подключить Kaspi?',
  limit: 'Когда ты лаешь?', block: 'Можешь заблокировать счёт?', graph: 'Что значат кружки и стрелки?',
  scheme: 'Какие бывают схемы?',
  mule: 'Кто такой дроппер?', scammed: 'Меня обманули мошенники',
  caller: 'Мне звонят из банка', stranger: 'Мне пришли чужие деньги', cancel: 'Как отменить перевод?',
  iban: 'Что такое IBAN?',
  transfer: 'Что такое транзакция?', credit: 'На меня взяли кредит',
  protect: 'Как защититься от мошенников?', crypto: 'Что такое криптокошелёк?',
  frozen: 'Почему банк держит мой перевод?',
  laundering: 'Что такое отмывание денег?', hello: 'Привет', bark: 'Погавкай',
};

let net = null; // сеть распаковываем при первом вопросе, чтобы приложение открывалось быстро

/**
 * @param question что спросил человек
 * @param world что пёс знает сейчас: { result, crypto, file, now, subject, marked, coins, shown, watching,
 * waiting, above, looking, hide, last (прошлый ответ пса), turn (сколько раз он уже отвечал),
 *   speaking, limit, eyes, can }
 * subject: { type, id } о чём говорили или что открыто на экране; shown: сколько карточек прошлого ответа уже
 * видно, и сами карточки
 * @returns {{ topic, say, more: string[], items: object[], buttons: object[], chips: string[], subject, now, draft }}
 *   say произносят вслух и пишут в облачко, more видно только в чате, now надо сделать сразу
 */
export function reply(question, world) {
  net ??= unpack(NET);
  const text = digits(plainTalk(question)), { last } = world; // «чё за счёт сто шестьдесят два» → «что за счёт 162»
  const small = smallTalk(text, last);
  if (small === 'yes' && last) { // «да» значит «да, расскажи то, что предложил»
    const offer = last.offer ?? (last.say.trim().endsWith('?') ? last.chips[0] : null), main = last.buttons.filter(({ main: first }) => first);
    if (offer) return reply(offer, { ...world, last: null });
    if (main.length) return whole({ topic: 'yes', say: 'Тогда нажмите кнопку.', buttons: main });
  }
  const asked = world.result ? askedAbout(text, world.result) : NOTHING, guesses = understand(text);
  const again = last?.topic === 'joke' && guesses[0].topic === 'more';
  const topic = small ?? (again ? 'joke' : choose(guesses, asked, world, text.toLowerCase())), subject = asked.one ?? (several(asked) ? null : world.subject ?? null);
  const answer = answerFor(topic, { ...world, asked, subject, text, guesses });
  // назвали дело или счёт: дальше «он» и «это дело» значат уже их
  return whole({ topic, subject: ONE.has(topic) ? asked.one : null, ...answer });
}
/** Ответ целиком: чего в нём нет, то пустое. */
const whole = answer => ({
  subject: null, now: null, draft: null, ...answer, more: list(answer.more), items: list(answer.items), buttons: list(answer.buttons),
  chips: list(answer.chips).slice(0, 3),
});
const list = value => (value ?? []).filter(Boolean);
/** Назвали сразу несколько: открытое на экране дело тут ни при чём. */
const several = ({ accounts, cases, rows, groups }) => Math.max(accounts.length, cases.length, rows.length, groups.length) > 1;

/** «Привет, как дела, есть что проверить?» Слушаем вопрос целиком и без приветствия, а верим тому, что понятнее. */
function understand(text) {
  const all = guess(text, net), rest = text.replace(HELLO, '');
  if (isNoise(text, net)) return all.map(({ topic }) => ({ topic, share: 0 }));
  if (!rest) return [{ topic: HOW_ARE.test(text) ? 'mood' : 'hello', share: 1 }, ...all];
  if (rest === text || isNoise(rest, net)) return all;
  const main = guess(rest, net);
  return main[0].share > all[0].share ? main : all;
}

/**
 * Тема вопроса. Нейросеть видит слова, но не знает, есть ли такой счёт в файле, поэтому последнее слово за
 * найденным номером.
 */
function choose([best, ...rest], asked, { result, subject }, text) {
  const named = asked.one || asked.accounts.length || asked.cases.length;
  if (asked.strangers.length && !named && (best.share < 0.6 || ONE.has(best.topic))) return 'missing';
  if (asked.bare && named) return 'about';
  if (COVER.test(text)) return 'hide';
  if (NOT.test(text) || NO_MARK.test(text)) {
    if (MARKS.test(text) && !/не (?:открыва|показыва|пиш)/.test(text)) return 'unmark';
    if (DOES.has(best.topic)) return 'refrain';
  }
  const which = result && !named ? whichOf(text) : null;
  if (which) return which;
  if (/(?<!\p{L})(?:пусти|запусти) (?:пса|тазы|собаку)/.test(text)) return 'run';
  if (
    asked.accounts.length === 2
      && (ONE.has(best.topic) || best.share < SURE || /(связ|знаком|общ|между|друг|вместе|плат|перевод)/.test(text) || COMPARE.test(text)))
    return 'pair';
  if ((asked.kind || /странност/.test(text)) && !named && /что (это )?(такое|значит|за)|как работает/.test(text))
    return 'scheme';
  if (best.topic === 'limit' && !LOUD.test(text)) return named || subject ? 'why' : 'risk';
  // назвали номер из файла, а тема про всё сразу или совсем про другое
  const loose = [
    'summary', 'parts', 'other', 'count', 'more', 'iban', 'hello', 'mood', 'top', 'leaders',
    ...(asked.one?.type === 'row' ? ['biggest'] : [])
  ];
  if (best.topic === 'count' && !named) { // «сколько опасных переводов больше 500 тысяч», а не «сколько всего»
    const about = whatOf(asked);
    if (about) return /опасн|подозр/.test(text) ? 'danger' : about;
  }
  if (best.topic === 'run' && /программ|приложени|раздел/.test(text)) return 'tour';
  if (best.topic === 'date' && !asked.period && (asked.min > 0 || asked.max < Infinity)) return 'biggest';
  if (best.topic === 'kinds' && asked.night && !asked.kind) return 'night';
  if (best.topic === 'hours' && asked.night) return /опасн|подозр/.test(text) ? 'danger' : 'night';
  if (named && (best.topic === 'risk' || best.topic === 'scheme' || (best.topic === 'safe' && /риск|оценк/.test(text))))
    return 'why';
  if (best.share >= SURE) return result && named && loose.includes(best.topic) ? 'about' : best.topic;
  if (named) return [best, ...rest.slice(0, 2)].find(({ topic }) => ONE.has(topic))?.topic ?? 'about';
  return whatOf(asked) ?? (isForeign(text) ? 'foreign' : 'unsure');
}

/** Номера нет, но назвали день, город, схему или сумму: тогда спросили о них. */
const whatOf = ({ period, city, kind, min, max, night, channel }) => (period ? 'date' : city ? 'city' : kind ? 'kinds'
  : min > 0 || max < Infinity ? 'biggest' : night ? 'night' : channel ? 'way' : null);

/** Спросили по-казахски или по-английски. Названия вроде Kaspi и номера счетов не в счёт. */
function isForeign(text) {
  const letters = text.match(/\p{L}/gu) ?? [], latin = letters.filter(letter => /[a-z]/.test(letter)).length;
  return /[әғқңөұүһі]/.test(text) || latin > letters.length / 2;
}

// Переспрашиваем по-разному, иначе кажется, что говоришь с автоответчиком
const GUESSES = ['Не уверен, что понял. Вы об этом?', 'Кажется, я понял не до конца. Вы об этом?', 'Давайте уточню. Вы об этом?'];
const LOST = [
  'Не понял вопроса. Спросите проще, например так:', 'Пока не понял. А если сказать по-другому?', 'Тут я потерял след. Подскажите, о чём речь?',
];

function answerFor(topic, world) {
  const { result, asked, guesses, shown } = world;
  if (topic === 'unsure') {
    const near = guesses.filter(({ topic: id, share }) => share > HINT && QUESTIONS[id] && (result
      || !NEED_FILE.has(id))).slice(0, 3).map(({ topic: id }) => QUESTIONS[id]);
    return {
      say: inTurn(near.length ? GUESSES : LOST, world.turn),
      chips: near.length
        ? near
        : result
        ? ['Что нового сегодня?', 'С чего начать?', 'Что ты умеешь?']
        : ['Что ты умеешь?', 'Как защититься от мошенников?'],
    };
  }
  if (topic === 'missing') return {
    say: `В файле нет такого номера: ${asked.strangers[0]}. Это не значит, что там всё чисто: я его просто не знаю.`,
    chips: ['Кто самый опасный?', 'Как защититься от мошенников?'],
  };
  if (topic === 'more') return shown?.items.length > shown?.count
    ? { say: 'Вот ещё.', items: shown.items.slice(shown.count) }
    : { say: 'Это всё, что есть. Спросите что-нибудь другое.', chips: ['С чего начать?', 'Что ты умеешь?'] };
  if (NEED_FILE.has(topic) && !result) {
    return {
      say: 'Сначала откройте файл с переводами, и я отвечу.',
      buttons: [button('Открыть файл', 'file', { main: true }), button('Взять пример', 'example')],
      chips: ['Какой нужен файл?', 'Что ты умеешь?'],
    };
  }
  // файл поменялся, и того счёта в нём больше нет
  const known = world.subject && (!result || !itemOf(result, world.subject)) ? { ...world, subject: null } : world;
  return ANSWERS[LISTS.has(topic) ? listTopic(topic, asked) : topic](known);
}

/** «Опасные в Караганде» это опасные с условием, а «что было в Караганде» это рассказ про город. */
const listTopic = (topic, { city, period }) => (
  topic === 'date' && !period && city ? 'city' : topic === 'city' && !city && period ? 'date' : topic);
