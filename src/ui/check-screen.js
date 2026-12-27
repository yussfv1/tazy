// Экран «Проверка»: лиса строит выдуманный город, пёс ищет подозрительные переводы, а мы сверяем с правильными ответами.
import { answersCsv, transfersCsv } from '../core/results.js';
import { decodeFile } from '../core/csv.js';
import { money, number, plural, times } from '../core/words.js';
import { readAnswers } from '../fox/answers.js';
import { addUp, checkTown, compare } from '../fox/check.js';
import { addCoins, checkCoins } from '../fox/coins.js';
import { huntScene } from '../fox/scene.js';
import { PAW } from '../graph/paw.js';
import { app, go, openRows } from './app.js';
import { badge } from './score.js';
import { choice, download, el, fill } from './dom.js';

const MANY = 60;
const view = { seed: 1000 + Math.floor(Math.random() * 9000), hard: false, one: null, many: null, progress: 0, answers: null };

export function checkScreen() {
  const screen = el('section.check');
  const refresh = (run = false) => fill(screen,
    hero(refresh, run),
    el('div.page', null, view.one && oneTown(view.one), manyTowns(refresh), ownAnswers(refresh)));
  refresh();
  return screen;
}

function hero(refresh, run) {
  const input = el('input', { type: 'number', min: 1, max: 999999, value: view.seed, required: true, id: 'town-number' });
  const build = seed => { view.seed = seed; view.one = checkTown(seed, { hard: view.hard }); refresh(true); };
  return el('div.hunt', null, huntScene({ found: Boolean(view.one), run }),
    el('div.hunt-text', null,
      el('h1', null, 'Лиса прячет, пёс ищет'),
      el('p', null,
        'Назовите любое число. Лиса построит по нему выдуманный город и спрячет мошенников среди обычных людей. ',
        'Пёс этих переводов никогда не видел, а мы знаем правильные ответы.'),
      el('form.actions', { onsubmit: event => { event.preventDefault(); build(Number(input.value)); } },
        el('label', { for: 'town-number' }, 'Город №'), input,
        el('button.main', { type: 'submit' }, view.one ? 'Построить другой' : 'Построить город'),
        choice('Какие мошенники', [{ id: false, title: 'Обычные' }, { id: true, title: 'Осторожные' }], view.hard, hard => {
          view.hard = hard;
          build(Number(input.value) || view.seed);
        })),
      view.hard && el('p.hint', null, 'Осторожные знают, на что лает пёс: ждут до двух суток, делят сумму между людьми и берут себе до 28%.')));
}

function oneTown(result) {
  const { town, seed, hidden, found, count, missed, extra } = result, name = `Город № ${seed}`;
  return [
    el('div.title-row', null, el('h2', null, `Нашёл ${number(found)} из ${number(hidden)} спрятанных переводов`),
      el('div.actions', null,
        el('button', { type: 'button', onclick: () => openRows(town.rows, name) }, 'Открыть этот город'),
        el('button', { type: 'button', onclick: () => download(`gorod-${seed}.csv`, transfersCsv(town.rows)) }, 'Скачать город'),
        el('button', { type: 'button', onclick: () => download(`gorod-${seed}-otvety.csv`, answersCsv(town.rows, town.truth)) }, 'Скачать ответы'))),
    el('p.lead', null, `Всего в городе ${plural(count, 'перевод', 'перевода', 'переводов')}. `,
      extra.length ? `Зря пёс залаял ${times(extra.length)}.` : 'Зря пёс ни разу не залаял.'),
    el('ul.hunted', null, kindsOf(result).map(([kind, line]) => el('li', null,
      el('span.kind', null, kind),
      el('span.prints', { 'aria-hidden': 'true' }, Array.from({ length: line.all }, (_, i) => print(i < line.found))),
      el('span.count', null, `${line.found} из ${line.all}`)))),
    el('p.legend-line', null, print(true), ' нашёл ', print(false), ' пропустил'),
    el('div.columns-2', null,
      mistakes('Что пропустил', missed, 'В этом городе пёс нашёл всё.', null, missed.some(({ row }) => row.risk.score >= 40)
        && 'Переводы с оценкой от 40 до 69 пёс заметил, но до высокого риска им не хватило. Здесь это тоже пропуск.'),
      mistakes('На что залаял зря', extra, 'Ни на одного честного человека.')),
  ];
}

const kindsOf = ({ kinds }) => Object.entries(kinds).sort((a, b) => b[1].all - a[1].all);
const print = found => el(`svg.print${found ? '.hit' : ''}`, { viewBox: '-5 -6 12 12' }, el('path', { d: PAW }));

function mistakes(title, list, empty, onPick = null, note = null) {
  return el('div', null, el('h3', null, title),
    list.length === 0 ? el('p.hint', null, empty) : el('ul.mistakes', null, list.slice(0, 8).map(({ row, kind }) => el('li', null,
      badge(row.risk.score),
      el('span', null,
        el('strong', null, money(row.amount)), `, ${kind}`,
        onPick && [' ', el('button.link', { type: 'button', onclick: () => onPick(row) }, row.id)]),
      el('span.note', null, row.risk.reasons[0].text)))),
    list.length > 8 && el('p.hint', null, `И ещё ${number(list.length - 8)}.`),
    note && el('p.hint', null, note));
}

function manyTowns(refresh) {
  const { many, progress } = view;
  const start = async () => {
    const results = [];
    for (let i = 0; i < MANY; i++) {
      results.push(checkTown(5000 + i, { hard: view.hard }));
      if (i % 6 === 5) { // отдаём экрану кадр, чтобы было видно, как идёт проверка
        view.progress = i + 1;
        button.textContent = `Город ${i + 1} из ${MANY}`;
        await new Promise(requestAnimationFrame);
      }
    }
    Object.assign(view, { many: { ...addUp(results), coins: addCoins(results.map(checkCoins)), hard: view.hard }, progress: 0 });
    refresh();
  };
  const button = el('button', { type: 'button', disabled: progress > 0, onclick: event => { event.target.disabled = true; start(); } },
    `Проверить на ${MANY} городах`);
  return el('div.many', null,
    el('div.title-row', null, el('h2', null, 'Один город может быть удачным'), button),
    !many && el('p', null, `Поэтому пса можно отправить сразу в ${MANY} городов. Это около 73 тысяч переводов.`),
    many && [
      el('dl.facts', null,
        fact(percent(many.recall), 'подозрительных нашёл'), fact(percent(many.precision), 'тревог были по делу'),
        fact(number(many.extra), 'раз залаял зря'), fact(number(many.count), 'переводов проверил')),
      el('p', null, `${many.hard ? 'Мошенники осторожные. ' : ''}${whyWrong(many.traps)}`),
      el('p', null, aboutWallets(many.coins)),
      el('ul.bars', null, kindsOf(many).map(([kind, line]) => el('li', null,
        el('span.kind', null, kind),
        el('span.bar', null, el('i', { style: `width:${(line.found / line.all * 100).toFixed(1)}%` })),
        el('span.count', null, `${number(line.found)} из ${number(line.all)}`)))),
    ],
    el('p.hint', null, 'Лису придумали мы сами, а настоящие мошенники хитрее. На настоящих данных пёс ошибался бы чаще.'));
}

const BARKED_AT = {
  'обычный перевод': 'обычный крупный перевод', 'покупка': 'большую покупку', 'долг': 'возврат долга',
  'зарплата': 'зарплату', 'подарок': 'сбор на подарок',
};

function whyWrong(traps) {
  const list = Object.entries(traps).sort((a, b) => b[1] - a[1]);
  if (!list.length) return 'Зря пёс не залаял ни разу.';
  const barks = list.map(([kind, count]) => `${times(count)} на ${BARKED_AT[kind] ?? kind}`).join(', ');
  return `Зря он залаял ${barks}. Чаще всего это честный человек, который впервые отправил много денег.`;
}

const aboutWallets = ({ real, said, right }) =>
  `Ещё в каждом городе есть второй файл, с кошельками. Из ${number(real)} дел, которые туда ведут, `
    + `пёс верно назвал ${number(right)}. Зря связал с кошельком ${number(said - right)}.`;

/** Свои размеченные данные: файл с ответами к тому файлу, который сейчас открыт. */
function ownAnswers(refresh) {
  const input = el('input', { type: 'file', accept: '.csv,text/csv', hidden: true, onchange: async () => {
    const { truth, known, error } = readAnswers(decodeFile(await input.files[0].arrayBuffer()));
    const rows = app.result.rows.filter(row => known.has(row.id));
    const problem = error ?? (rows.length ? null : 'Номера операций в ответах не совпали ни с одним переводом из открытого файла.');
    view.answers = problem ? { problem } : { ...compare(rows, truth), file: app.file };
    refresh();
  } });
  const { answers } = view, show = answers && (answers.problem || answers.file === app.file);
  return el('div.own-answers', null,
    el('div.title-row', null, el('h2', null, 'У вас есть правильные ответы?'),
      el('button', { type: 'button', disabled: !app.result, onclick: () => input.click() }, 'Выбрать файл с ответами'), input),
    el('p', null, app.result
      ? `Сверим их с тем, что пёс нашёл в файле «${app.file}». Нужны две колонки: transaction_id и пометка 1 или 0.`
      : 'Сначала откройте файл с переводами на экране «Данные», потом дайте файл с ответами.'),
    show && (answers.problem
      ? el('p.error', { role: 'alert' }, answers.problem)
      : [el('p.lead', null, `Нашёл ${number(answers.found)} из ${number(answers.hidden)}, зря залаял ${times(answers.extra.length)}.`),
        el('div.columns-2', null,
          mistakes('Что пропустил', answers.missed, 'Ничего.', openRow),
          mistakes('На что залаял зря', answers.extra, 'Ни разу.', openRow))]));
}

const openRow = row => go('risks', { selected: { type: 'row', id: row.id } });
const percent = share => `${(share * 100).toFixed(1).replace('.', ',')}%`;
const fact = (value, name) => el('div', null, el('dt', null, name), el('dd', null, value));
