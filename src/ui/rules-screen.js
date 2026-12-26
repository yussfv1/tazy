// Экран «Как считает»: признаки, веса, что пёс не считает подозрительным и чего он не умеет.
import { NOSE, ALIBI_LIMIT } from '../core/nose.js';
import { SIGNS } from '../core/signs/index.js';
import { KIND_NAMES } from '../core/cases.js';
import { LEVELS } from '../core/score.js';
import { app } from './app.js';
import { el } from './dom.js';

const WEIGHTS = { ring: NOSE.ring.weight, chain: NOSE.chain.weight, collector: NOSE.collector.weight, split: NOSE.split.weight, night: NOSE.night.weight, teleport: NOSE.teleport.weight, amount: NOSE.amount.weight, small: NOSE.small.firstTime };

export function rulesScreen() {
  return el('section.page.rules', null,
    el('h1', null, 'Как пёс считает риск'),
    el('p.lead', null, 'Пёс проверяет каждый перевод по восьми признакам. У признака есть вес: чем он выше, тем подозрительнее находка.'),
    el('ul.signs', null, SIGNS.map(sign => el('li', null,
      el('span.weight-big', null, String(WEIGHTS[sign.id])),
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
    el('h2', null, 'Чего пёс не умеет'),
    el('ul', null,
      el('li', null, 'Он не знает, кто виноват. Первый счёт в цепочке часто принадлежит обманутому человеку, поэтому такому счёту мы ставим средний риск и советуем позвонить.'),
      el('li', null, 'Он ошибается. Человек может впервые в жизни отправить крупную сумму, и это будет честный перевод.'),
      el('li', null, 'Город, новый счёт и банкомат сами по себе не дают высокой оценки.'),
      el('li', null, 'Если деньги пролежали на счёте дольше полутора часов, цепочку он может не заметить.')));
}

function found(id) {
  if (!app.result) return null;
  const kinds = id === 'chain' ? ['chain', 'diamond'] : [id];
  const text = kinds.map(kind => [KIND_NAMES[kind], app.result.cases.filter(item => item.kind === kind).length]).filter(([name, count]) => name && count);
  return text.length > 0 && el('p.hint', null, `В этом файле: ${text.map(([name, count]) => `${name.toLowerCase()}, ${count}`).join('; ')}`);
}
