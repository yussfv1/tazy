// Экран «Как считает»: признаки, веса, что пёс не считает подозрительным и чего он не умеет.
import { ALIBI_LIMIT, NOSE } from '../core/nose.js';
import { FINDS } from '../core/signs/index.js';
import { HOUR, duration, plural } from '../core/words.js';
import { LEVELS } from '../core/score.js';
import { app } from './app.js';
import { el } from './dom.js';

export function rulesScreen() {
  return el('section.page.rules', null,
    el('h1', null, 'Как пёс считает риск'),
    el('p.lead', null, 'Пёс проверяет каждый перевод по девяти признакам. У признака есть вес: чем он выше, тем подозрительнее находка.'),
    el('ul.signs', null, [...FINDS].sort((a, b) => b.weight - a.weight).map(signBlock)),
    el('div.columns-2', null,
      el('div', null, howItAddsUp(), notFitted()),
      el('div', null, calmThings(), wallets(), limits())));
}

const signBlock = sign => el('li', null,
  el('span.weight-big', null, String(sign.weight)),
  el('div', null,
    el('h3', null, sign.name, sign.own && el('span.own', null, 'наш признак')),
    el('p', null, sign.about),
    found(sign.id)));

function found(id) {
  const count = app.result?.cases.filter(item => item.kind === id).length;
  return count > 0 && el('p.hint', null, `В этом файле: ${plural(count, 'дело', 'дела', 'дел')}`);
}

const howItAddsUp = () => el('section', null,
  el('h2', null, 'Как складываются веса'),
  el('p', null, 'Каждый следующий признак закрывает только часть того, что осталось до ста. Поэтому мелочи не могут поднять тревогу сами.'),
  ladder(),
  el('ul.levels', null, LEVELS.map((level, i) => el('li', null,
    el(`span.badge.${level.id}`, null, `${level.from}+`),
    ` ${level.name} риск, от ${level.from} до ${i ? LEVELS[i - 1].from - 1 : 100}`))));

const EXAMPLE = [
  { text: 'Цепочка', weight: 80 },
  { text: 'Крупная сумма', weight: 15 },
  { text: 'Первый перевод этому человеку', weight: 12 },
];

/** Лесенка весов: на настоящем переводе из открытого файла, а без файла на придуманном. */
function ladder() {
  const row = app.result?.cases[0]?.top;
  const reasons = row?.risk.reasons ?? EXAMPLE;
  let score = 0;
  return el('figure.ladder', null,
    el('figcaption.hint', null, row ? `Вот как получилась оценка ${row.risk.score} у перевода ${row.id}:` : 'Например:'),
    el('ol', null, reasons.map(({ text, weight }) => {
      const before = score;
      score += (100 - score) * weight / 100;
      return el('li', null,
        el('span', null, `${text}, вес ${weight}`),
        el('span.step', { 'aria-hidden': 'true' }, el('i.done', { style: `width:${before}%` }), el('i', { style: `width:${score - before}%` })),
        el('strong', null, String(Math.round(score))));
    })));
}

const calmThings = () => el('section', null,
  el('h2', null, 'На что пёс не лает'),
  el('p', null, `Если странности есть обычное объяснение, оценка не поднимется выше ${ALIBI_LIMIT}.`),
  el('ul', null,
    el('li', null, 'Зарплата: давний счёт днём платит сразу многим людям.'),
    el('li', null, 'Сбор на подарок: одинаковые суммы от многих людей, деньги остались на счёте.'),
    el('li', null, 'Крупная покупка: получателю в разные дни платят много разных людей.')));

const notFitted = () => el('section', null,
  el('h2', null, 'Не подогнан ли пёс под один файл?'),
  el('p', null, 'Нет. Мы сдвинули восемь главных границ в обе стороны, иногда вдвое. ',
    'В файле организаторов пёс каждый раз находил те же самые 102 перевода. ',
    'Повторить можно командой ', el('code', null, 'npm run limits'), '.'),
  el('p', null, 'А на экране «Проверка» пёс работает с городом, которого никогда не видел.'));

/** Второй файл. Числа берём из тех же границ, по которым пёс и ищет. */
const wallets = () => el('section', null,
  el('h2', null, 'Куда деньги ушли из банка'),
  el('p', null, 'Это видно, если добавить второй файл, с крипто-кошельками. ',
    'Пёс связывает кошелёк с банковским переводом, когда сошлись время и сумма: ',
    `деньги пришли не позже чем через ${duration(NOSE.coin.wait)}, и потерялось не больше ${NOSE.coin.fee * 100}%.`),
  el('p', null, 'Суммы могут совпасть и случайно. Поэтому пёс сдвигает те же переводы на другие дни и часы. ',
    `Если они и там совпадают так же хорошо чаще, чем в ${String(NOSE.coin.chance * 100).replace('.', ',')}% попыток, он молчит.`),
  el('p', null, 'На оценки второй файл не влияет.'));

const limits = () => el('section', null,
  el('h2', null, 'Чего пёс не умеет'),
  el('ul', null,
    el('li', null, 'Он не знает, кто виноват. Первый счёт в цепочке часто принадлежит обманутому человеку. ',
      'Поэтому такому счёту мы ставим средний риск и советуем позвонить.'),
    el('li', null, 'Он ошибается. Человек может впервые в жизни отправить крупную сумму, и это будет честный перевод. ',
      'А продавец, которому за два дня заплатили пятеро и который сразу рассчитался с поставщиком, похож на сборщика.'),
    el('li', null, 'Он видит только то, что есть в файлах. Что было раньше, он не знает.'),
    el('li', null, `Если деньги пролежали на счёте дольше ${NOSE.chain.wait / HOUR} часов, цепочку он может не заметить.`)));
