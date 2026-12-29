// Ответы про одно дело, счёт или перевод: почему опасно, где деньги, что делать, о чём спросить владельца.
// world.subject: про что речь { type, id }. Его назвали в вопросе, или он открыт на экране, или о нём
// говорили только что.
import { adviceFor, adviceForRow, explainAccount, idsOf } from '../core/explain.js';
import { total } from '../core/ledger.js';
import { nextStep, trailIn } from '../core/next.js';
import { channelName, dayAndClock, duration, few, money, transfers } from '../core/words.js';
import { stillIn } from '../crypto/words.js';
import { HOT, button, capital, card, cards, cases } from './cards.js';
import { itemOf } from './about-file.js';
import { letterAbout } from './letter.js';
import { wantsMark } from './wish.js';

const WHICH = {
  say: 'Про какой счёт или дело рассказать? Назовите номер, например «счёт 162» или «дело 5». Или откройте его на экране.',
  chips: ['С чего начать?', 'Кто самый опасный?'],
};
const NAMES = {
  case: item => `дело «${item.name}»`, group: item => `группу «${item.title}»`, account: item => `счёт ${item.id}`,
  row: item => `перевод ${item.id}`,
};
const sentences = reasons => reasons.map(({ text }) => `${text}.`);
/** Номера операций, чтобы любой ответ можно было проверить по таблице. */
const proof = rows => rows.length > 0 && `${rows.length > 1 ? 'Операции' : 'Операция'}: ${idsOf(rows)}.`;

/** Дело, к которому относится счёт или перевод. У счёта берём самое опасное. */
const caseOf = ({ type }, item) => (type === 'case' ? item : type === 'group' ? item.cases[0] : item.cases[0] ?? null);
/** Кому звонить: владельцу счёта, а в деле тому, с кого всё началось. */
const ownerOf = ({ result }, { type }, item) =>
  (type === 'account' ? item : result.accounts.get(type === 'row' ? item.from : caseOf({ type }, item).rows[0].from));

/** Ответу нужен предмет. Нет его: переспрашиваем. */
const about = answer => world => {
  const { subject, result } = world, item = subject && itemOf(result, subject);
  return item ? { subject, ...answer(world, item, subject) } : WHICH;
};

/**
 * «Объясни этот счёт»: тот же черновик, что на странице счёта, только короче. У каждого факта стоят
 * номера операций.
 */
function draftOf(account) {
  const { who, facts } = explainAccount(account);
  const side = (rows, word) => rows.length && `${word} ${transfers(rows.length)} на ${money(total(rows))}`;
  const others = (rows, key, word) => {
    const ids = [...new Set(rows.map(row => row[key]))];
    return ids.length > 0 && `${word} ${few(ids, 3)}`;
  };
  return {
    say: who,
    more: [
      [side(account.in, 'Получил'), side(account.out, 'отправил')].filter(Boolean).join(', ').replace(/^о/, 'О') + '.',
      `${capital([others(account.in, 'from', 'деньги пришли от'), others(account.out, 'to', 'ушли на')].filter(Boolean).join(', '))}.`,
      ...facts.map(({ text, rows }) => [text, proof(rows)].filter(Boolean).join(' ')),
      account.notes.length > 0 && 'Это черновик из посчитанных признаков. Проверьте его перед звонком.',
    ],
    items: account.cases.length ? cards('case', account.cases) : [card('account', account)],
    buttons: [account.notes.length > 0 && button('Весь черновик', 'explain', { type: 'account', id: account.id })],
    chips: ['Почему такой риск?', 'О чём спросить владельца?', 'Есть связанные дела?'],
  };
}
const proofOf = (type, item) => {
  if (type === 'account') return [...new Set(explainAccount(item).facts.flatMap(({ rows }) => rows))];
  return type === 'case' ? item.rows : [];
};

export const ABOUT_ONE = {
  about: about((world, item, { type }) => {
    const chips = ['Почему такой риск?', 'Что с ним делать?', 'Где сейчас деньги?'];
    if (type === 'row') {
      return {
        say: `Перевод ${item.id}: ${money(item.amount)} со счёта ${item.from} на ${item.to}. Риск ${item.risk.score} из 100, `
          + `${item.risk.level.name}.`,
        more: [
          `${[dayAndClock(item.time), item.city, channelName(item.channel)].filter(Boolean).join(', ')}.`,
          ...sentences(item.risk.reasons),
        ],
        items: [card('row', item), ...cards('case', item.cases, 1)], chips,
      };
    }
    if (type === 'account') return draftOf(item);
    return {
      say: `${item.title}. ${item.story}`, more: [item.now?.text, `${item.ask}.`], items: [card(type, item)],
      buttons: [button('Пустить пса по следу', 'run', { type, id: item.number })], chips,
    };
  }),

  why: about((world, item, { type }) => {
    const risk = type === 'case' ? item.top.risk : item.risk;
    const chips = ['Что с ним делать?', 'Как ты считаешь риск?', 'Ты ошибся'];
    if (!risk) return { say: item.story, more: [`${item.ask}.`], chips };
    const [first, ...rest] = sentences(risk.reasons);
    return {
      say: risk.score < HOT ? `Риск низкий, ${risk.score} из 100. ${first}` : `Риск ${risk.score} из 100. ${first}`,
      more: [type === 'case' && item.story, ...rest, proof(proofOf(type, item))], items: [card(type, item)], chips,
    };
  }),

  /** Где деньги. Если дело не назвали, показываем все, где их ещё можно остановить. */
  where(world) {
    const { result, crypto, asked, text } = world, subject = asked.one || !/счетах|всего|всех/.test(text.toLowerCase()) ? world.subject : null;
    const item = subject && itemOf(result, subject), found = item && caseOf(subject, item);
    const chips = ['Что с ним делать?', 'Сколько времени осталось?'];
    if (found) return {
      say: found.now.text || 'По файлу не видно, где эти деньги сейчас.',
      more: [found.now.left > 0 && `${found.ask}.`], subject,
      items: [card('case', found)], buttons: [button('Показать путь', 'run', { type: 'case', id: found.number })],
      chips,
    };
    if (item)
      return { say: 'С этим счётом подозрительных дел нет, искать нечего.', subject, chips: ['С чего начать?'] };
    const rest = stillIn(result.cases, crypto), list = rest.map(({ item: one }) => one), left = rest.reduce((sum, one) => sum + one.left, 0);
    if (!list.length)
      return { say: 'Судя по файлу, все подозрительные деньги уже ушли дальше.', chips: ['С чего начать?'] };
    return {
      say: `Судя по файлу, ${money(left)} ещё лежат на последних счетах. Это ${cases(list.length)}, начните с самого крупного.`,
      items: cards('case', list), chips: ['С чего начать?', 'Сколько времени осталось?'],
    };
  },

  todo(world) {
    const { result, subject } = world, item = subject && itemOf(result, subject);
    if (!item) return {
      say: 'Сначала откройте самое важное дело, потом позвоните владельцу и отметьте дело для проверки.',
      buttons: [button('Все опасные', 'danger')],
      chips: ['С чего начать?', 'Кто мог пострадать?'],
    };
    const { type, id } = subject,
      advice = { account: adviceFor, row: adviceForRow }[type]?.(item)
        ?? (type === 'case' || type === 'group' ? item.ask : null);
    if (!advice) return { say: 'Ничего делать не нужно: здесь всё спокойно.', subject, chips: ['С чего начать?'] };
    return {
      say: /[.»]$/.test(advice) ? advice : `${advice}.`,
      more: ['Потом отметьте для проверки: это попадёт в отчёт. Решаете вы, сам я ничего не блокирую.'], subject,
      items: [card(type, item)],
      buttons: [
        button('Отметить для проверки', 'mark', { type, id }),
        button('Письмо', 'say', { text: 'Напиши письмо об этом' }),
      ],
      chips: ['О чём спросить владельца?', 'Где сейчас деньги?'],
    };
  },

  call: about((world, item, subject) => {
    const owner = ownerOf(world, subject, item);
    const { questions } = explainAccount(owner, undefined, subject.type === 'account' ? null : caseOf(subject, item));
    const [first, ...rest] = questions;
    if (!first) return { say: `Счёт ${owner.id} спокойный, звонить владельцу незачем.`, chips: ['С чего начать?'] };
    return {
      say: `Позвоните владельцу ${owner.id} и спросите: «${first}»`,
      more: [...rest.map(text => `Потом: «${text}»`), 'Говорите спокойно и не обвиняйте: человек мог сам пострадать.'],
      items: [card('account', owner)],
      buttons: [
        button('Скопировать вопросы', 'copy', { text: questions.map((text, i) => `${i + 1}. ${text}`).join('\n') }),
      ],
      chips: ['Что с ним делать?', 'Напиши письмо об этом'],
    };
  }),

  /** Когда деньги уйдут дальше. В старом файле это уже случилось, поэтому говорим, как быстро они шли. */
  next(world) {
    const { result, subject, now } = world, item = subject && itemOf(result, subject),
      found = (item && caseOf(subject, item))
        ?? result.cases.find(({ now: { left }, kind }) => left > 0 && kind === 'chain');
    const duty = 'Когда я сторожу новые переводы, то в каждой тревоге пишу, сколько осталось времени.';
    if (!found) return { say: duty, chips: ['Как включить дежурство?'] };
    // ждать следующий шаг можно, только если деньги шли по счетам друг за другом
    const trail = found.next ? trailIn(found, found.rows.at(-1)) : [], step = trail.length > 1 ? nextStep(trail) : null,
      base = {
        subject: { type: 'case', id: found.number }, items: [card('case', found)],
        chips: ['Где сейчас деньги?', 'Что с ним делать?'],
      };
    if (!step) return { ...base, say: found.now.text || duty, more: [found.now.text && duty] };
    return {
      ...base,
      say: `В деле «${found.name}» деньги лежали на каждом счёте в среднем ${duration(step.wait)}. Значит, дальше `
        + `${step.time < now ? 'их ждали' : 'они уйдут'} около ${dayAndClock(step.time)}.`,
      more: [
        step.time < now && 'Это время уже прошло, а следующего перевода в файле нет. Возможно, деньги ещё на месте.',
        found.now.text, duty,
      ],
    };
  },

  safe(world) {
    const { result, subject } = world;
    const item = subject && itemOf(result, subject);
    const account = subject?.type === 'account' && item;
    if (item && !account) { // «это точно мошенник?» про открытое дело или перевод
      const score = item.score ?? item.risk.score;
      return {
        say: `Наверняка сказать нельзя. Риск ${score} из 100: ${score < HOT ? 'поводов для тревоги мало' : 'это повод проверить, а не приговор'}.`,
        more: ['Я вижу переводы, но не знаю, кто и зачем их отправил. Решает человек.'],
        subject, items: [card(subject.type, item)], chips: ['Почему такой риск?', 'Что с ним делать?'],
      };
    }
    if (!account) return {
      say: 'Назовите номер счёта, и я скажу, что о нём известно. Если счёта нет в файле, я его просто не знаю.',
      chips: ['Как защититься от мошенников?', 'Кто самый опасный?'],
    };
    const { id, risk } = account, calm = risk.score < HOT;
    return {
      say: calm
        ? `По этому файлу счёт ${id} спокойный: риск ${risk.score} из 100.`
        : `Осторожно: у счёта ${id} риск ${risk.score} из 100. ${risk.reasons[0].text}.`,
      more: [calm
        ? 'Но я вижу только один файл. Если сомневаетесь, позвоните человеку по номеру, который знаете сами.'
        : 'Не переводите, пока не узнаете, кто это и за что платите.'],
      subject, items: [card('account', account)], chips: ['Почему такой риск?', 'Как защититься от мошенников?'],
    };
  },

  /** «А как посмотреть?» Открываем сразу и подсказываем, как сделать это самому. */
  open(world) {
    const { result, subject, text } = world, item = subject && itemOf(result, subject),
      chips = ['Почему такой риск?', 'Пусти пса по следу', 'Что с ним делать?'];
    if (!item) return {
      say: 'Нажмите на любую карточку под моим ответом, и я её открою. Всё опасное лежит в разделе «Опасные».',
      buttons: [button('Все опасные', 'danger')], chips: ['С чего начать?', 'Кто самый опасный?'],
    };
    const how = /(как|где|куда)/.test(text.toLowerCase())
      ? ' Можно и самому: нажмите на карточку под моим ответом.'
      : '';
    return {
      say: `Открываю ${NAMES[subject.type](item)}.${how}`, now: { what: 'open', ...subject },
      items: how ? [card(subject.type, item)] : [], chips,
    };
  },

  run(world) {
    const { result, subject } = world;
    const item = subject && itemOf(result, subject);
    const found = item ? caseOf(subject, item) : result.cases[0];
    if (!found) return { say: 'Здесь нет подозрительного пути, бежать не по чему.', chips: ['С чего начать?'] };
    return {
      say: `Беру след: ${found.name}.`, now: { what: 'run', type: 'case', id: found.number },
      subject: { type: 'case', id: found.number },
      chips: ['Где сейчас деньги?', 'Что с ним делать?'],
    };
  },

  mark: about((world, item, subject) => {
    const done = world.marked.some(({ type, id }) => type === subject.type && id === subject.id);
    const name = NAMES[subject.type](item);
    if (!done && !wantsMark(world.text)) return { // «ты отметил дело 4?» это вопрос, и сам пёс ничего не отмечает
      say: `Не отмечено: ${name}.`, items: [card(subject.type, item)],
      buttons: [button('Отметить для проверки', 'mark', subject)], chips: ['Что я отметил?', 'Почему такой риск?'],
    };
    return {
      say: done ? `Уже отмечено: ${name}.` : `Отметил для проверки ${name}. Найдёте в отчёте.`,
      now: done ? null : { what: 'mark', on: true, ...subject }, chips: ['Что я отметил?', 'Напиши письмо об этом'],
    };
  }),

  /** «Не отмечай», «сними отметку». Отметки не было: просто ничего не делаем. */
  unmark(world) {
    const { result, subject } = world, item = subject && itemOf(result, subject);
    const done = item && world.marked.some(({ type, id }) => type === subject.type && id === subject.id);
    return {
      say: done ? `Снял отметку: ${NAMES[subject.type](item)}.` : 'Хорошо, не отмечаю.', subject: item ? subject : null,
      now: done ? { what: 'mark', on: false, ...subject } : null, chips: ['Что я отметил?', 'Покажи опасные переводы'],
    };
  },

  /** «Не открывай», «не пиши письмо»: пёс и сам без просьбы ничего не делает. */
  refrain: () => ({ say: 'Хорошо, не буду.', chips: ['Что ты умеешь?', 'С чего начать?'] }),

  letter(world) {
    const { result, subject, file } = world, item = subject && itemOf(result, subject),
      draft = letterAbout({ result, file, subject: item && subject, item });
    return {
      say: item
        ? `Готов черновик письма про ${NAMES[subject.type](item)}. Проверьте его перед отправкой.`
        : 'Готов черновик письма про весь файл. Проверьте его перед отправкой.',
      subject: item ? subject : null, draft,
      buttons: [button('Скопировать', 'copy', { text: draft.text }), button('Открыть в почте', 'mail', { draft })],
      chips: ['Что с ним делать?', 'Сделай отчёт'],
    };
  },
};
