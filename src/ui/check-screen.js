// Экран «Точность»: программа строит выдуманный город с мошенниками, пёс ищет их, а мы сверяем с правильными ответами.
import { answersCsv, transfersCsv } from '../core/results.js';
import { money, number, percent, times } from '../core/words.js';
import { addUp, checkTown } from '../fox/check.js';
import { addCoins, checkCoins } from '../fox/coins.js';
import { addRivals, checkRivals } from '../fox/rivals.js';
import { mayReplace, openRows } from './files.js';
import { choice, download, el, fill, shown, whenShown } from './dom.js';
import { icon } from './icons.js';
import { menu } from './menu.js';
import { fact, mistakes } from './mistakes.js';
import { ownAnswers } from './own-answers.js';

const MANY = 60;
const chance = (from, to) => from + Math.floor(Math.random() * (to - from));
// first: номер первого из шестидесяти городов, те же проверяет npm run check
const view = { seed: chance(1000, 10_000), first: 5000, hard: false, one: null, many: null };

export function checkScreen() {
  const screen = el('section.page');
  const refresh = () => fill(screen,
    el('header.page-head', null, el('h1', null, 'Точность'), foxes(refresh)),
    el('p.lead', null,
      'Программа строит выдуманные города и прячет в них мошенников. Пёс этих переводов не видел, а правильные ответы известны.'),
    view.hard
      && el('p.hint', null,
        'Осторожные знают, на что лает пёс: ждут до двух суток, делят сумму между людьми и берут себе до 28%.'),
    manyTowns(refresh), oneTown(refresh), ownAnswers(refresh)) && screen.isConnected && shown();
  view.one ??= checkTown(view.seed, { hard: view.hard });
  refresh();
  return screen;
}

/** Каких мошенников прятать в городах. Прежние результаты к новым не относятся. */
const FOXES = [{ id: false, title: 'Обычные' }, { id: true, title: 'Осторожные' }];
const foxes = refresh => el('div.controls', null, 'Мошенники:', choice('Какие мошенники', FOXES, view.hard, hard => {
  Object.assign(view, { hard, one: checkTown(view.seed, { hard }), many: null });
  refresh();
}));

function oneTown(refresh) {
  const { town, seed, hidden, found, count, missed, extra } = view.one, result = view.one;
  const input = el('input', { type: 'number', min: 1, max: 999999, value: seed, required: true, id: 'town' });
  const build = event => {
    event.preventDefault();
    view.seed = Number(input.value);
    view.one = checkTown(view.seed, { hard: view.hard });
    refresh();
  };
  return el('section', null,
    el('header.page-head', null, el('h2', null, 'Один город поближе'),
      el('form.controls',
        { onsubmit: build },
        el('label', { for: 'town' }, 'Город №'),
        input,
        el('button', { type: 'submit' }, 'Построить'))),
    el('div.verdict', null,
      el('dl.facts', null,
        fact(`${number(found)} из ${number(hidden)}`, 'спрятанных переводов нашёл'),
        fact(number(extra.length), 'ложных тревог'),
        fact(number(count), 'переводов в городе')),
      menu([icon('save'), 'Этот город', icon('down')], [
        {
          title: 'Открыть в приложении',
          icon: 'cases',
          onclick: async () => { if (await mayReplace()) openRows(town.rows, `Город № ${seed}`); },
        },
        {
          title: 'Скачать переводы',
          icon: 'rows',
          onclick: () => download(`gorod-${seed}.csv`, transfersCsv(town.rows)),
        },
        {
          title: 'Скачать ответы',
          icon: 'tick',
          onclick: () => download(`gorod-${seed}-otvety.csv`, answersCsv(town.rows, town.truth)),
        },
      ])),
    bars(result),
    (missed.length > 0 || extra.length > 0)
      && el('div.halves', null, mistakes('Пропустил', missed), mistakes('Ложные тревоги', extra)),
    missed.some(({ row }) => row.risk.level.id === 'medium')
      && el('p.hint', null, 'От 40 до 69: пёс заметил, но до высокого риска не хватило. Здесь это тоже пропуск.'));
}

const bars = ({ kinds }) => el('ul.bars', null, Object.entries(kinds).sort((a, b) => b[1].all - a[1].all).map(([kind, { found, all }]) => el(
  'li',
  null,
  el('span', null, kind),
  el('span.step', { 'aria-hidden': 'true' }, el('i.done', { style: `width:${(found / all * 100).toFixed(1)}%` })),
  el('b.num', null, `${number(found)} из ${number(all)}`))));

function manyTowns(refresh) {
  const { many, first, hard } = view, hint = el('p.hint', null, `Города с № ${first} по № ${first + MANY - 1}`);
  const others = () => { Object.assign(view, { first: chance(10_000, 900_000), many: null }); refresh(); };
  const check = async () => {
    // ушли с экрана или выбрали другие города
    const results = [], rivals = [], current = () => hint.isConnected && view.first === first && view.hard === hard;
    for (let i = 0; i < MANY && current(); i++) {
      results.push(checkTown(first + i, { hard }));
      rivals.push(checkRivals(results.at(-1)));
      if (i % 4 < 3) continue;
      // отдаём экрану кадр, чтобы было видно, как идёт проверка
      hint.textContent = `Проверяю город ${i + 1} из ${MANY}`;
      await new Promise(requestAnimationFrame);
    }
    if (!current()) return;
    view.many = { ...addUp(results), coins: addCoins(results.map(checkCoins)), rivals: addRivals(rivals) };
    refresh();
  };
  if (!many) whenShown(check);
  return el('section', null,
    el('header.page-head', null,
      el('div', null, el('h2', null, `${MANY} городов сразу`), hint),
      many && el('button', { type: 'button', onclick: others }, `Другие ${MANY} городов`)),
    many && [
      el('dl.facts', null,
        fact(percent(many.recall), 'подозрительных нашёл'),
        fact(percent(many.precision), 'тревог по делу'),
        fact(number(many.extra), 'ложных тревог'),
        fact(number(many.count), 'переводов проверил')),
      bars(many),
      el('div.halves', null, wrong('Пропустил', missedKinds(many.kinds)),
        wrong('Зря залаял', Object.entries(many.traps))),
      el('p', null, aboutWallets(many.coins)),
      el('h3', null, 'А если проще?'), compareTable(many.rivals),
      el('p.hint', null, 'Города те же. Лес отметил столько же переводов, сколько пёс: так видно, кто точнее.')],
    el('p.hint', null, 'Этих мошенников придумали мы. Настоящие хитрее, и на настоящих данных пёс ошибался бы чаще.'));
}

/** Те же города, но ищет не пёс. */
const compareTable = rivals => el('table.versus', null,
  el('thead', null,
    el('tr', null, ['Кто ищет', 'Нашёл', 'Ложных тревог'].map(title => el('th', { scope: 'col' }, title)))),
  el('tbody', null,
    rivals.map(({ id, name, recall, extra }) => el('tr',
      { class: id },
      el('td', null, name),
      el('td', null, percent(recall)),
      el('td', null, number(extra))))));

const missedKinds = kinds => Object.entries(kinds)
  .map(([kind, { all, found }]) => [kind, all - found])
  .filter(([, count]) => count);

/** Ошибки по видам: [[вид, сколько]], самые частые первыми. */
function wrong(title, list) {
  const count = list.reduce((sum, [, size]) => sum + size, 0);
  return el('div', null, el('h3', null, count ? `${title} ${times(count)}` : `${title}: ни разу`),
    el('ul.links', null,
      [...list]
        .sort((a, b) => b[1] - a[1])
        .map(([kind, size]) => el('li', null, el('b.num', null, number(size)), el('span', null, kind)))));
}

const aboutWallets = ({ real, said, right }) =>
  `Кошельки: верно назвал ${number(right)} из ${number(real)}, зря связал ${number(said - right)}.`;
