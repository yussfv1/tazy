// Первая часть обучения. Человек сам проходит одно настоящее дело из примера: от списка до отчёта.
import { LEVELS } from '../core/score.js';
import { choose, go, select } from '../ui/app.js';
import { app } from '../ui/state.js';
import { el } from '../ui/dom.js';
import { chooseFile } from '../ui/file-button.js';
import { icon } from '../ui/icons.js';
import { isMarked, setMark } from '../ui/marks.js';
import { day } from '../core/words.js';
import { pickShow } from '../dog/show.js';

/** own: у человека был открыт свой файл, после обучения он вернётся. */
export function caseLesson({ own }) {
  const { item } = pickShow(app.result);
  const id = item.number;
  const middle = item.accounts[2];
  const press = selector => document.querySelector(selector)?.click();
  const row = `.list [data-id="${id}"]`;
  const node = `.board [data-id="${middle}"]`;
  const running = () => Boolean(document.querySelector('.graph.running'));
  let started = false;
  const openCase = () => { if (app.focus?.id !== id || !app.inside) choose('case', id); };
  const top = () => document.querySelector('.detail')?.scrollTo(0, 0);

  return [
    {
      title: 'Это дела', text: 'Пёс нашёл подозрительные переводы и собрал связанные вместе. Сверху самые опасные.',
      task: `Откройте цепочку за ${day(item.start)}`, target: row,
      before: () => go('cases', {
        list: 'case',
        selected: null,
        focus: { type: 'case', id: app.result.cases.find(other => other.number !== id).number },
      }),
      done: () => app.focus?.id === id && app.inside, act: () => press(row),
    },
    {
      title: `Риск ${item.score} из 100`,
      text: 'Чем больше число, тем подозрительнее. Красные дела проверяйте первыми.', extra: () => scale(item.score),
      target: '[data-tour=head] .score', before: openCase,
    },
    {
      title: 'Путь денег', text: 'Кружок это счёт, стрелка это перевод. Деньги идут слева направо.',
      task: 'Пустите пса по следу', pose: 'stand',
      target: '[data-tour=graph]', press: '[data-tour=run]',
      before: () => { openCase(); select(null); started = false; top(); },
      quiet: () => running() && (started = true), done: () => started && !running(),
      act: () => { if (!running()) press('[data-tour=run]'); },
    },
    {
      title: 'Кто это?', text: 'Про любой счёт можно узнать отдельно.', task: `Нажмите на ${middle}`, target: node,
      around: '.board svg', alone: true,
      before: () => { openCase(); if (app.selected) select(null); },
      done: () => app.selected?.id === middle, act: () => select({ type: 'account', id: middle }),
    },
    {
      title: 'Три ответа',
      text: 'Почему такая оценка, что было с деньгами и что сделать. Каждую причину можно проверить по переводам под графом.',
      target: '[data-tour=strip]',
      before: () => { if (app.selected?.id !== middle) select({ type: 'account', id: middle }); },
    },
    {
      title: 'Решаете вы', text: 'Пёс не знает, кто виноват. Он показывает, кого проверить.', task: 'Отметьте дело',
      target: '[data-tour=mark]',
      before: () => { setMark('case', id, false); select(null); },
      done: () => isMarked('case', id), act: () => press('[data-tour=mark]'),
    },
    {
      title: 'Отчёт в один щелчок',
      text: 'Всё отмеченное соберётся в PDF: путь денег, причины и что спросить у владельца.',
      target: '[data-tour=report]',
      before: () => { setMark('case', id, true); go('cases', { selected: null, focus: { type: 'case', id } }); },
    },
    {
      title: 'Дело разобрано', pose: 'stand',
      text: 'Теперь познакомьтесь с псом. Его можно спросить, поставить на экран и оставить сторожить.',
      before: () => {
        setMark('case', id, false);
        go('cases', { selected: null, focus: { type: 'case', id } });
        top();
      },
      actions: [
        own ? { title: 'Вернуться к моему файлу' } : { title: 'Открыть свой файл', onclick: () => chooseFile() },
        { title: 'Дальше', main: true, more: true },
      ],
    },
  ];
}

const ALSO = [
  ['accounts', 'Счета', 'все, от опасных к спокойным'], ['rows', 'Переводы', 'весь файл одной таблицей'],
  ['check', 'Точность', 'сколько пёс находит и где ошибается'], ['trick', 'Обмани пса', 'побудьте мошенником'],
];

/** Самый конец: что ещё есть в приложении и куда идти дальше. */
export const ending = ({ own }) => ({
  extra: () => el('ul.also', null, ALSO.map(([name, title, note]) => el('li', null, icon(name), el('b', null, title), el('span', null, note)))),
  actions: own ? [{ title: 'Вернуться к моему файлу', main: true }] : [
    { title: 'Остаться на примере' }, { title: 'Открыть свой файл', main: true, onclick: () => chooseFile() },
  ],
});

/** Линейка риска: где стоит эта оценка. */
const scale = score => el('div.risk-line',
  { role: 'img', 'aria-label': `Оценка ${score}: до 40 низкий риск, до 70 средний, дальше высокий` },
  [...LEVELS]
    .reverse()
    .map(({ id, name, from }, i, list) => el(`span.${id}`,
      { style: `flex:${(list[i + 1]?.from ?? 100) - from}` },
      el('i'),
      name)),
  el('b', { style: `left:${score}%` }));
