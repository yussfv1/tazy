// Что показать в окошке: для каждого состояния слова, кнопки и картинка. Как это нарисовать, решает window.js.
import { movesOf, total } from '../core/ledger.js';
import { clock, dayAndClock, money, plural, transfers } from '../core/words.js';
import { accountText, alarmText, bills } from './talk.js';

const HOT = 40; // с такой оценки счёт уже стоит посмотреть
const PATH = { id: 'path', title: 'Показать путь', main: true };
const MARK = { id: 'mark', title: 'Отметить', rest: ' для проверки' };
const ALONE = { mood: 'calm', sun: true, spot: 0.48, size: 1.7, tags: false }; // пёс один посреди степи
const SLEEPS = { ...ALONE, pose: 'lie', sleep: true }, GUARDS = { ...ALONE, pose: 'rest' };

export const VIEWS = {
  /** За файлом пёс не следит и дремлет, но на вопросы отвечает. Если следит за новыми строками, голова поднята. */
  doze: (view, { file, result, watching, trouble }) => {
    if (!result) return { title: 'Сторожить нечего', text: ['Откройте файл в приложении.'], picture: SLEEPS };
    if (trouble) return { title: 'Файл читается не весь', text: [trouble], picture: GUARDS };
    const { count, cases, to } = result.summary;
    return watching
      ? { title: `Слежу за ${file}`, text: [`${transfers(count)}, последний ${dayAndClock(to)}.`], picture: GUARDS }
      : {
        title: 'Спросите про любой счёт',
        text: [`${transfers(count)}, ${plural(cases, 'дело', 'дела', 'дел')}. За новыми пока не слежу.`],
        picture: SLEEPS,
      };
  },

  /** Короткое сообщение: например, что показанное окно закрыли. */
  note: ({ title, text }) => ({ title, text: [text], close: true, picture: SLEEPS }),

  /** Показ идёт, а странного ещё не было. last: перевод, который пришёл только что. */
  quiet: ({ last }) => ({
    title: 'Пока тихо',
    text: [last ? `${clock(last.time)}, ${last.from} → ${last.to}, ${money(last.amount)}.` : 'Жду первый перевод.'],
    picture: GUARDS,
  }),

  /** Тревога. Закрывает её только решение человека, а «Показать путь» просто убирает тучу. */
  alarm: ({ alarm, waiting }) => {
    const { item, row, trail, next, accounts, seen } = alarm, over = row.channel === 'atm';
    const cities = item.kind === 'teleport' && { from: item.edge[0], to: item.edge[1], km: item.km };
    const route = !cities && routeOf(trail, accounts);
    const mood = seen ? { mood: 'calm' } : { mood: 'alarm', bark: over ? null : row.id };
    return {
      title: seen ? 'Ждёт вашего решения' : null, score: item.score, text: alarmText(alarm),
      links: [{ id: 'trust', title: 'Это свои' }],
      actions: waiting
        ? [PATH, { ...MARK, tight: true }, { id: 'next', title: `Ещё ${waiting}`, about: 'Показать другую тревогу' }]
        : [PATH, MARK],
      picture: { ...mood, ...(cities ? { cities, spot: 0.5, tags: false } : route
        ? { route: { ...route, here: route.stops.length - 1, next: Boolean(next), soon: next?.time, tone: 'hot' } }
        : { fan: fanOf(trail, accounts), spot: 0.55 }) },
    };
  },

  /** Человек решил. Пёс ложится рядом со следом, а решение ещё можно вернуть. */
  decided: ({ how, alarm }) => {
    const route = routeOf(alarm.trail, alarm.accounts), own = how === 'trust';
    return {
      title: own ? 'Понял, это свои' : 'Отметил для проверки',
      text: [own ? 'На этот путь больше не лаю.' : 'Дело ждёт вас в разделе «Дела».'],
      links: [{ id: 'undo', title: 'Вернуть' }], close: true,
      picture: { mood: 'calm', pose: 'lie', spot: 0.47, dogSpot: 0.73, gap: 0.17, size: 0.8,
        ...(
          route
            ? { route: { ...route, here: route.stops.length - 1, whole: true, tone: own ? 'calm' : 'hot' } }
            : {}) },
    };
  },

  /** Ответ на вставленный номер счёта. */
  account: ({ id }, { result }) => {
    const account = result.accounts.get(id);
    if (!account) return VIEWS.missing({ text: id }); // файл на диске заменили, пока человек читал ответ
    const { score, level } = account.risk, hot = score >= HOT;
    const base = {
      title: `${id}, ${account.role}`, score, level: `${capital(level.name)} риск.`, text: accountText(account),
      close: true,
    };
    if (account.shop && !score) {
      const count = new Set(account.in.map(row => row.from)).size;
      return {
        ...base,
        picture: { mood: 'calm', pose: 'lie', spot: 0.33, dogSpot: 0.72, size: 0.92, tags: false, crowd: { count } },
      };
    }
    const rows = account.cases[0]?.rows, route = hot && rows && routeOf(rows, result.accounts);
    const picture = route
      ? {
        route: { ...route, here: route.stops.findIndex(stop => stop.id === id), whole: true, sums: true, tone: 'hot' },
        gap: 0.4,
      }
      : {
        fan: hot && rows
          ? fanOf(rows, result.accounts, id)
          : { ...fanOf(movesOf(account), result.accounts, id), tone: 'calm' },
      };
    return {
      ...base,
      ...(hot && { actions: [PATH, MARK], short: PATH }),
      picture: { mood: 'calm', spot: 0.5, pose: 'stand', ...picture },
    };
  },

  /** Ответ на номер операции. */
  row: ({ id }, { result }) => {
    const row = result.rows.find(item => item.id === id);
    if (!row) return VIEWS.missing({ text: id });
    const { score, level, reasons } = row.risk, hot = score >= HOT;
    return {
      title: `${id}, ${money(row.amount)}`, score, level: `${capital(level.name)} риск.`,
      text: [`${reasons[0].text}.`], close: true,
      ...(hot && { actions: [PATH, MARK], short: PATH }),
      picture: {
        mood: 'calm',
        pose: 'stand',
        spot: 0.68,
        gap: 0.42,
        route: { ...routeOf([row], result.accounts), here: 1, whole: true, tone: hot ? 'hot' : 'calm' },
      },
    };
  },

  /** Чистый снег: таких следов нет. */
  missing: ({ text }) => ({
    title: text ? 'Такого счёта в файле нет' : 'Не нашёл номеров счетов',
    text: [
      text
        ? `Вы вставили «${text}». Это не значит, что он чистый: я его просто не знаю.`
        : 'Я понимаю только номера счетов и операций из файла. Вставленный текст уже забыл.',
    ],
    close: true,
    picture: { mood: 'calm', pose: 'stand', look: 'around', spot: 0.5, tags: false, size: 1 },
  }),

  /** Пёс смотрит на показанное окно или прочитал вставленный текст с несколькими номерами. */
  seen: ({ ids, pasted }, { result }) => {
    const seen = ids.map(id => result.accounts.get(id)).filter(Boolean).sort((a, b) => b.risk.score - a.risk.score);
    const count = bills(seen.length);
    return {
      title: pasted
        ? `В этом тексте ${count} из файла`
        : seen.length
        ? `Вижу на экране ${count} из файла`
        : 'Смотрю на ваше окно',
      close: pasted,
      ...(
        seen.length
          ? { note: 'Остальное прочитать не могу.' }
          : { text: ['Номеров из файла пока не вижу, а остальное прочитать не могу.'] }),
      seen,
      picture: seen.length
        ? { mood: 'calm', pose: 'stand', spot: 0.128, stopAt: 0.29, size: 0.9, tags: false, hideSmall: true }
        : { ...ALONE, sun: false, size: 1, pose: 'stand', look: 'around' },
    };
  },

  /** Пёс отвечает: слова стоят в облачке. talks: пока звучит голос, пасть двигается. */
  talk: ({ answer: { say, more, items, buttons }, talks }) => {
    const [first] = buttons,
      actions = [
        first ? { id: 'answer', title: first.title, main: true } : items.length && { id: 'item', title: 'Показать', main: true },
        (more.length > 0 || items.length > 0) && { id: 'chat', title: 'Подробнее' },
      ].filter(Boolean);
    return {
      bubble: true, text: [say], close: true, actions: actions.length ? actions : null,
      picture: { ...ALONE, pose: 'stand', spot: 0.4, size: 1.1, inBubble: true, talks },
    };
  },

  /** Слушает один вопрос. heard: что уже услышал. */
  listening: ({ heard }) => ({
    bubble: true, text: [heard || 'Слушаю вас…'], close: true, picture: { ...ALONE, pose: 'stand', spot: 0.4, size: 1.1, inBubble: true },
  }),

  /** Первый раз просим разрешение прямо в окошке. */
  permit: ({ title, text }) => ({
    title, text: [text], close: true, actions: [{ id: 'allow', title: 'Разрешить', main: true }, { id: 'refuse', title: 'Не надо' }],
    picture: { ...ALONE, pose: 'rest', size: 1 },
  }),

  /** Ответ на вопрос «Что ты видишь?» прямо в окошке. */
  eyes: (view, { eyes, result }) => ({
    title: 'Что я вижу', text: [`Сейчас пёс ${eyes}. Остальное на экране закрыто.`], close: true,
    actions: [{ id: 'settings', title: 'Изменить в приложении' }],
    picture: {
      mood: 'calm',
      pose: 'stand',
      spot: 0.4,
      tags: false,
      size: 0.8,
      look: -1,
      sheets: [
        { at: 0.15, open: Boolean(result), title: 'файл' }, { at: 0.63, title: 'почта' }, { at: 0.86, title: 'чаты' },
      ],
    },
  }),
};

const capital = text => text[0].toUpperCase() + text.slice(1);
const person = (id, accounts) => ({ id, score: accounts.get(id)?.risk.score ?? 0 });

/** Если каждый перевод начинается там, где кончился прошлый, это путь. Несколько переводов между двумя счетами тоже. */
function routeOf(rows, accounts) {
  const [first] = rows, key = first.id;
  if (rows.every((row, i) => !i || row.from === rows[i - 1].to)) {
    const stops = [first.from, ...rows.map(row => row.to)].map(id => person(id, accounts));
    if (rows.at(-1).channel === 'atm') stops.at(-1).name = 'банкомат';
    return { key, stops, links: rows.map(({ amount, time }) => ({ amount, time })) };
  }
  if (rows.every(row => row.from === first.from && row.to === first.to)) {
    return {
      key,
      stops: [first.from, first.to].map(id => person(id, accounts)),
      links: [{ amount: total(rows), time: first.time }],
    };
  }
  return null;
}

/** Много людей и один счёт: слева те, кто платил, справа те, кому платил он. */
function fanOf(rows, accounts, id = busiest(rows)) {
  const unique = (list, field) => [...new Set(list.map(row => row[field]))]
    .slice(0, 12)
    .map(other => person(other, accounts));
  return {
    me: person(id, accounts), before: unique(rows.filter(row => row.to === id), 'from'),
    after: unique(rows.filter(row => row.from === id), 'to'), tone: 'hot',
  };
}

function busiest(rows) {
  const count = new Map();
  for (const row of rows) for (const id of [row.from, row.to]) count.set(id, (count.get(id) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0][0];
}
