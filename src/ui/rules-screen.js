// Экран «Как считает»: признаки, веса, пример на настоящем переводе и чего пёс не умеет.
import { ALIBI_LIMIT, NOSE, QUIET, VICTIM_LIMIT } from '../core/nose.js';
import { LEVELS, SUSPICIOUS, combine } from '../core/score.js';
import { FINDS } from '../core/signs/index.js';
import { HOUR, duration, money, plural } from '../core/words.js';
import { goBack } from './app.js';
import { app, find } from './state.js';
import { nameOf } from './detail.js';
import { el } from './dom.js';
import { icon } from './icons.js';

export function rulesScreen() {
  const from = app.path.at(-1), item = asked(from);
  return el('section.page', null,
    from && el('button.quiet.back', { type: 'button', onclick: goBack }, icon('back'), nameOf(from)),
    el('header.page-head', null, el('h1', null, 'Как пёс считает риск')),
    item && sums(item, `Откуда ${item.risk.score} у ${item.row ? 'перевода' : 'счёта'} ${item.id}`),
    el('p.lead', null, `${SIGNS}. Чем больше число слева, тем сильнее признак.`),
    smaller(app.result?.summary.scale) && el('p', null, smaller(app.result.summary.scale)),
    el('ul.signs', null, [...FINDS].sort((a, b) => b.weight - a.weight).map(sign => el('li', null,
      el('b.num', null, String(sign.weight)),
      el('h3', null, sign.name, sign.own && el('small', null, 'придумали мы')),
      el('p', null, sign.about),
      el('span.hint', null, inFile(sign.id))))),
    !item && sums(app.result?.cases[0]?.top ?? EXAMPLE, 'Как складывается оценка'),
    el('section', null, el('h2', null, 'Три уровня'), el('ul.levels', null, LEVELS.map((level, i) => el('li', null,
      el(`b.${level.id}`, null, `${level.from}–${i ? LEVELS[i - 1].from - 1 : 100}`), ` ${level.name} риск`)))),
    el('section', null, el('h2', null, 'Подробнее'),
      more('Почему веса такие', el('p', null,
        `Вес отвечает на вопрос: хватит ли одного этого признака, чтобы позвать человека. Высокий риск начинается с ${SUSPICIOUS}.`), points(
        `Кольцо, цепочка и дробление весят по ${NOSE.ring.weight}. Это целая схема, и честному человеку она почти не нужна.`,
        `Скачок суммы весит ${NOSE.amount.weight}. Один он тревогу поднимает, но еле-еле: крупная покупка бывает у каждого.`,
        `Телепорт весит ${NOSE.teleport.weight}. Одного чужого города мало, нужна ещё одна странность.`,
        `Новый счёт, банкомат и первый перевод весят ${NOSE.small.newAccount}–${NOSE.small.firstTime}. Такое бывает у всех, `
          + 'и сами они тревогу не поднимают.',
        'Веса мы поставили по смыслу, а потом проверили: сдвинули все сильные на 5 вверх и вниз, и в учебном файле пёс нашёл '
          + 'те же 102 перевода.')),
      more('Когда пёс молчит', el('p', null, `Если странности есть обычное объяснение, оценка не выше ${ALIBI_LIMIT}.`), points(
        'Зарплата: давний счёт днём платит сразу многим, каждому один раз.',
        'Сбор на подарок: одинаковые суммы от многих людей, деньги остались на счёте или ушли в магазин.',
        'Крупная покупка: этому получателю в разные дни платят разные люди.',
        'Торговля: покупатели платят понемногу почти каждый день, а выручка лежит на счёте или уходит одним и тем же людям.',
        'На посту он ещё и ждёт: если давний счёт днём отправил с сайта первую крупную сумму, это может быть начало зарплаты.')),
      more('Чего пёс не знает', points(
        'Кто виноват. Первый счёт в цепочке часто принадлежит обманутому человеку, а карту в двух городах могли украсть. Поэтому им '
          + 'мы ставим средний риск. Выше он бывает, если деньги к человеку вернулись или его счёт заметили и в другой схеме.',
        'Что было до первой строки файла.',
        'Почему человек отправил крупную сумму. Иногда это честный перевод, и пёс ошибается. Пример: откройте «Точность», город '
          + '№ 5023. Там честная покупка на 2 743 957 ₸ получила 75.',
        'Чем торгует продавец. Если в файле всего пара дней и он сразу рассчитался с поставщиком, он похож на сборщика. '
          + 'Новый магазин, откуда каждый вечер забирают всю выручку, тоже.',
        `Цепочку, где деньги лежали на счёте дольше ${NOSE.chain.wait / HOUR} часов, он может пропустить.`,
        'Схемы, где каждый перевод выглядит обычным. Например, двойной возврат: второй платёж пёс ловит, а первый с виду обычный.')),
      more('Не подогнан ли он под один файл',
        el('p', null,
          'Восемь главных границ мы сдвигали в обе стороны, иногда вдвое. В учебном файле пёс каждый раз находил те же 102 перевода.')),
      more('Как он связывает перевод и кошелёк',
        el('p', null,
          `Должны сойтись время и сумма: деньги пришли не позже чем через ${duration(NOSE.coin.wait)}, и потерялось не больше `
            + `${NOSE.coin.fee * 100}%. Если на других днях и часах суммы совпадают так же хорошо, пёс молчит. На оценки кошельки не влияют.`))),
    el('p.ending', null, 'Оценка не доказывает вину. Решает человек.'));
}

/** Границы в описаниях обычные. Если в файле всё мельче, говорим, какие они на самом деле. */
const smaller = scale => scale < 1
  && `Суммы в этом файле небольшие, поэтому границы в тенге пёс уменьшил: вместо ${money(NOSE.amount.minAmount)} берёт `
    + `${money(NOSE.amount.minAmount * scale)}, и так же все остальные.`;

const SIGNS = `${plural(FINDS.length, 'признак', 'признака', 'признаков')}, `
  + `${plural(FINDS.filter(sign => sign.own).length, 'придумали', 'придумали', 'придумали')} мы сами`;

const inFile = kind => {
  const count = app.result?.cases.filter(item => item.kind === kind).length;
  return count > 0 && `в файле ${plural(count, 'дело', 'дела', 'дел')}`;
};

const more = (title, ...body) => el('details', null, el('summary', null, title), body);
const points = (...list) => el('ul', null, list.map(text => el('li', null, text)));

/**
 * Про что человек спросил «Как посчитано»: перевод или счёт. У дела берём его самый опасный перевод. null:
 * раздел открыли сами.
 */
function asked(from) {
  const target = from?.selected ?? from?.focus, item = target && find(target);
  if (target?.type === 'case') return { ...item.top, row: true };
  return item && ['row', 'account'].includes(target.type) ? { ...item, row: target.type === 'row' } : null;
}

const EXAMPLE = { risk: { reasons: [
  { text: 'Деньги пришли и через 19 минут ушли дальше', weight: 80 },
  { text: 'Крупная сумма, раньше таких не было', weight: 15 }, { text: 'Первый перевод этому человеку', weight: 12 },
] } };

/** Лесенка: как из причин по одной складывается оценка. */
function sums({ id, risk, notes }, title) {
  const quiet = notes?.length === 0; // у счёта без дел складывать нечего
  let score = 0;
  return el('section', null,
    el('h2', null, title),
    el('p.hint', null,
      quiet
        ? `В подозрительных делах этого счёта нет. Оценку ему даёт его самый необычный перевод, и она не бывает выше ${QUIET.limit}.`
      : `Каждая следующая причина закрывает часть того, что осталось до ста.${id ? '' : ' Например:'}`),
    !quiet && el('ol.ladder', null, risk.reasons.map(({ text, weight }) => {
      const before = score;
      score += (100 - score) * weight / 100;
      return el('li', null, el('span', null, text),
        el('span.step',
          { 'aria-hidden': 'true' },
          el('i', { style: `width:${before}%` }),
          el('i.new', { style: `width:${score - before}%` })),
        el('b.num', null, String(Math.round(score))));
    })),
    capped(risk, notes) && el('p', null, capped(risk, notes)));
}

/** Почему оценка меньше, чем получилось на лесенке. */
function capped({ reasons, score, alibi, placeOnly }, notes) {
  if (!score || combine(reasons) === score) return null;
  if (alibi)
    return `Но нашлось обычное объяснение, поэтому оценка ${score}. С объяснением она не бывает выше ${ALIBI_LIMIT}.`;
  if (placeOnly) return `Но странный здесь только город. Для высокого риска этого мало, поэтому оценка ${score}.`;
  return notes?.length
    ? `Но этот человек мог сам пострадать или просто получил деньги, поэтому оценка ${score}. Выше ${VICTIM_LIMIT} таким людям не ставим.`
    : null;
}
