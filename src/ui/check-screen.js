// Экран «Точность»: программа строит выдуманный город с мошенниками, пёс ищет их, а мы сверяем с правильными ответами.
import { answersCsv, transfersCsv } from '../core/results.js';
import { decodeFile } from '../core/csv.js';
import { money, number, times } from '../core/words.js';
import { readAnswers } from '../fox/answers.js';
import { addUp, checkTown, compare } from '../fox/check.js';
import { addCoins, checkCoins } from '../fox/coins.js';
import { open, openRows } from './app.js';
import { app } from './state.js';
import { choice, download, el, fill } from './dom.js';
import { icon } from './icons.js';
import { menu } from './menu.js';
import { badge } from './score.js';

const MANY = 60, SHOWN = 6;
const view = { seed: 1000 + Math.floor(Math.random() * 9000), hard: false, one: null, many: null, answers: null };

export function checkScreen() {
  const screen = el('section.page');
  const refresh = () => fill(screen,
    el('header.page-head', null, el('h1', null, 'Точность')),
    el('p.lead', null, 'Программа строит выдуманный город и прячет в нём мошенников. Пёс этих переводов не видел, а правильные ответы известны.'),
    controls(refresh), oneTown(view.one), manyTowns(refresh), ownAnswers(refresh));
  view.one ??= checkTown(view.seed, { hard: view.hard });
  refresh();
  return screen;
}

function controls(refresh) {
  const input = el('input', { type: 'number', min: 1, max: 999999, value: view.seed, required: true, id: 'town' });
  const build = seed => { Object.assign(view, { seed, one: checkTown(seed, { hard: view.hard }) }); refresh(); };
  return el('form.controls', { onsubmit: event => { event.preventDefault(); build(Number(input.value)); } },
    el('label', { for: 'town' }, 'Город №'), input, el('button', { type: 'submit' }, 'Построить'),
    choice('Какие мошенники', [{ id: false, title: 'Обычные' }, { id: true, title: 'Осторожные' }], view.hard, hard => { view.hard = hard; build(Number(input.value) || view.seed); }),
    view.hard && el('p.hint', null, 'Осторожные знают, на что лает пёс: ждут до двух суток, делят сумму между людьми и берут себе до 28%.'));
}

function oneTown(result) {
  const { town, seed, hidden, found, count, missed, extra } = result;
  return el('section', null,
    el('div.verdict', null,
      el('dl.facts', null, fact(`${number(found)} из ${number(hidden)}`, 'спрятанных переводов нашёл'), fact(number(extra.length), 'ложных тревог'), fact(number(count), 'переводов в городе')),
      menu([icon('save'), 'Этот город', icon('down')], [
        { title: 'Открыть в приложении', icon: 'cases', onclick: () => openRows(town.rows, `Город № ${seed}`) },
        { title: 'Скачать переводы', icon: 'rows', onclick: () => download(`gorod-${seed}.csv`, transfersCsv(town.rows)) },
        { title: 'Скачать ответы', icon: 'tick', onclick: () => download(`gorod-${seed}-otvety.csv`, answersCsv(town.rows, town.truth)) },
      ])),
    bars(result),
    (missed.length > 0 || extra.length > 0) && el('div.halves', null, mistakes('Пропустил', missed), mistakes('Ложные тревоги', extra)),
    missed.some(({ row }) => row.risk.level.id === 'medium') && el('p.hint', null, 'От 40 до 69: пёс заметил, но до высокого риска не хватило. Здесь это тоже пропуск.'));
}

const bars = ({ kinds }) => el('ul.bars', null, Object.entries(kinds).sort((a, b) => b[1].all - a[1].all).map(([kind, { found, all }]) => el('li', null,
  el('span', null, kind), el('span.step', { 'aria-hidden': 'true' }, el('i.done', { style: `width:${(found / all * 100).toFixed(1)}%` })), el('b.num', null, `${number(found)} из ${number(all)}`))));

function mistakes(title, list, onPick = null) {
  return el('div', null, el('h3', null, title, ` ${list.length || ''}`),
    list.length === 0 ? el('p.hint', null, 'Нет') : el('ul.links', null, list.slice(0, SHOWN).map(({ row, kind }) => el('li', { title: row.risk.reasons[0].text },
      badge(row.risk.score), el('span', null, `${money(row.amount)}, ${kind}`, onPick && [' ', el('button.link', { type: 'button', onclick: () => onPick(row) }, row.id)])))),
    list.length > SHOWN && el('p.hint', null, `и ещё ${number(list.length - SHOWN)}`));
}

function manyTowns(refresh) {
  const { many } = view;
  const start = async () => {
    const results = [];
    button.disabled = true;
    for (let i = 0; i < MANY; i++) {
      results.push(checkTown(5000 + i, { hard: view.hard }));
      if (i % 4 === 3) { // отдаём экрану кадр, чтобы было видно, как идёт проверка
        button.textContent = `Город ${i + 1} из ${MANY}`;
        await new Promise(requestAnimationFrame);
      }
    }
    view.many = { ...addUp(results), coins: addCoins(results.map(checkCoins)), hard: view.hard };
    refresh();
  };
  const button = el('button', { type: 'button', class: many ? '' : 'main', onclick: start }, `Проверить на ${MANY} городах`);
  return el('section', null,
    el('header.page-head', null, el('h2', null, `Сразу ${MANY} городов`), button),
    !many && el('p.hint', null, 'Один город может быть удачным. В шестидесяти около 73 тысяч переводов.'),
    many && [
      el('dl.facts', null, fact(percent(many.recall), 'подозрительных нашёл'), fact(percent(many.precision), 'тревог по делу'), fact(number(many.extra), 'ложных тревог'), fact(number(many.count), 'переводов проверил')),
      bars(many),
      el('p', null, `${many.hard ? 'Мошенники осторожные. ' : ''}${whyWrong(many.traps)} ${aboutWallets(many.coins)}`)],
    el('p.hint', null, 'Этих мошенников придумали мы. Настоящие хитрее, и на настоящих данных пёс ошибался бы чаще.'));
}

const BARKED_AT = { 'обычный перевод': 'обычный крупный перевод', 'покупка': 'большую покупку', 'долг': 'возврат долга', 'зарплата': 'зарплату', 'подарок': 'сбор на подарок' };

function whyWrong(traps) {
  const list = Object.entries(traps).sort((a, b) => b[1] - a[1]);
  if (!list.length) return 'Ложных тревог не было.';
  return `Зря он залаял ${list.map(([kind, count]) => `${times(count)} на ${BARKED_AT[kind] ?? kind}`).join(', ')}.`;
}

const aboutWallets = ({ real, said, right }) => `Кошельки: верно назвал ${number(right)} из ${number(real)}, зря связал ${number(said - right)}.`;

/** Свои размеченные данные: файл с ответами к тому файлу, который сейчас открыт. */
function ownAnswers(refresh) {
  const input = el('input', { type: 'file', accept: '.csv,text/csv', hidden: true, onchange: async () => {
    const { truth, known, error } = readAnswers(decodeFile(await input.files[0].arrayBuffer()));
    const rows = app.result.rows.filter(row => known.has(row.id));
    const problem = error ?? (rows.length ? null : 'Номера операций в ответах не совпали ни с одним переводом из открытого файла.');
    view.answers = problem ? { problem, file: app.file } : { ...compare(rows, truth), file: app.file };
    refresh();
  } });
  const { answers } = view, show = answers?.file === app.file && answers;
  const openRow = row => open('row', row.id);
  return el('section', null,
    el('header.page-head', null, el('h2', null, 'Ваши правильные ответы'), el('button', { type: 'button', disabled: !app.result, onclick: () => input.click() }, 'Выбрать файл с ответами'), input),
    el('p.hint', null, app.result ? `Сверим с файлом ${app.file}. Нужны две колонки: transaction_id и пометка 1 или 0.` : 'Сначала откройте файл с переводами, потом дайте к нему ответы.'),
    show && (show.problem ? el('p.trouble', { role: 'alert' }, show.problem) : [
      el('dl.facts', null, fact(`${number(show.found)} из ${number(show.hidden)}`, 'нашёл'), fact(number(show.extra.length), 'ложных тревог')),
      el('div.halves', null, mistakes('Пропустил', show.missed, openRow), mistakes('Ложные тревоги', show.extra, openRow))]));
}

const percent = share => `${(share * 100).toFixed(1).replace('.', ',')}%`;
const fact = (value, name) => el('div', null, el('dt', null, name), el('dd', null, value));
