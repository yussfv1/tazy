// Экран «Как считает»: признаки, веса, что пёс не считает подозрительным и чего он не умеет.
import { ALIBI_LIMIT } from '../core/nose.js';
import { FINDS } from '../core/signs/index.js';
import { plural } from '../core/words.js';
import { LEVELS } from '../core/score.js';
import { app } from './app.js';
import { el } from './dom.js';

export function rulesScreen() {
  return el('section.page.rules', null,
    el('h1', null, 'Как пёс считает риск'),
    el('p.lead', null, 'Пёс проверяет каждый перевод по девяти признакам. У признака есть вес: чем он выше, тем подозрительнее находка.'),
    el('ul.signs', null, FINDS.map(sign => el('li', null,
      el('span.weight-big', null, String(sign.weight)),
      el('div', null, el('h3', null, sign.name, sign.own && el('span.own', null, 'наш признак')), el('p', null, sign.about), found(sign.id))))),
    el('div.columns-2', null,
      el('div', null, el('h2', null, 'Как складываются веса'),
        el('p', null, 'Каждый следующий признак закрывает часть того, что осталось до ста. Цепочка с весом 80 и первый перевод новому человеку с весом 12 дают 82, а не 92. Поэтому мелочи не могут поднять тревогу сами.'),
        el('ul.levels', null, LEVELS.map((level, i) => el('li', null, el(`span.badge.${level.id}`, null, `${level.from}+`), ` ${level.name} риск, от ${level.from} до ${i ? LEVELS[i - 1].from - 1 : 100}`)))),
      el('div', null, el('h2', null, 'На что пёс не лает'),
        el('p', null, `Если странности есть обычное объяснение, оценка не поднимется выше ${ALIBI_LIMIT}.`),
        el('ul', null,
          el('li', null, 'Зарплата: давний счёт днём платит сразу многим людям.'),
          el('li', null, 'Сбор на подарок: одинаковые суммы от многих людей, деньги остались на счёте.'),
          el('li', null, 'Крупная покупка: получателю в разные дни платят много разных людей.')))),
    el('h2', null, 'Не подогнан ли пёс под один файл?'),
    el('p', null, 'Нет. Мы сдвинули каждую границу в обе стороны, иногда вдвое, и в файле организаторов пёс каждый раз находил те же самые 102 перевода. Повторить можно командой npm run limits. А на экране «Проверка» пёс работает с городом, которого никогда не видел.'),
    el('h2', null, 'Чего пёс не умеет'),
    el('ul', null,
      el('li', null, 'Он не знает, кто виноват. Первый счёт в цепочке часто принадлежит обманутому человеку, поэтому такому счёту мы ставим средний риск и советуем позвонить.'),
      el('li', null, 'Он ошибается. Человек может впервые в жизни отправить крупную сумму, и это будет честный перевод.'),
      el('li', null, 'Город, новый счёт и банкомат сами по себе не дают высокой оценки.'),
      el('li', null, 'Если деньги пролежали на счёте дольше трёх часов, цепочку он может не заметить.')));
}

function found(id) {
  const count = app.result?.cases.filter(item => item.kind === id).length;
  return count > 0 && el('p.hint', null, `В этом файле: ${plural(count, 'дело', 'дела', 'дел')}`);
}
