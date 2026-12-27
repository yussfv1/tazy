// Экран «Обмани пса»: человек сам придумывает, как увести деньги, а пёс ищет их в городе, которого раньше не видел.
// Обмануть его можно, и мы это не прячем. Важно другое: сколько времени и денег на это уйдёт.
import { DAY, HOUR, MINUTE, duration, lowerFirst, money, plural, times, took } from '../core/words.js';
import { SUSPICIOUS } from '../core/score.js';
import { chase } from '../fox/plan.js';
import { open } from './app.js';
import { mayReplace, openRows } from './files.js';
import { choice, el, fill, narrow, shown, whenShown } from './dom.js';
import { hound } from './hound.js';
import { icon } from './icons.js';
import { race } from './trick-race.js';

const upTo = most => Array.from({ length: most }, (_, i) => i + 1);
const SLIDERS = [
  { id: 'sum', title: 'Украсть', list: [50, 100, 150, 200, 300, 500, 900, 1500, 3000].map(thousand => thousand * 1000), say: money },
  { id: 'parts', title: 'Разделить', list: upTo(12), say: count => (count === 1 ? 'не делить' : `на ${plural(count, 'часть', 'части', 'частей')}`) },
  { id: 'middlemen', title: 'Провести через', list: upTo(6), say: count => plural(count, 'чужой счёт', 'чужих счёта', 'чужих счетов') },
  { id: 'wait', title: 'Ждать на каждом', list: [5 * MINUTE, 30 * MINUTE, 2 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 3 * DAY], say: duration },
  {
    id: 'fee', title: 'Отдать каждому посреднику', list: [1, 5, 10, 20, 30, 40].map(percent => percent / 100),
    say: part => `${Math.round(part * 100)}%`,
  },
];
const ENDS = [{ id: 'atm', title: 'Банкомат' }, { id: 'account', title: 'Чужой счёт' }, { id: 'home', title: 'Обратно себе' }];
const MULES = [{ id: true, title: 'Новые' }, { id: false, title: 'Обычных людей' }];

const NOTICED = 20; // с риском меньше этого рассказывать не о чем

const plan = { sum: 900_000, parts: 1, middlemen: 3, wait: 30 * MINUTE, fee: 0.05, end: 'atm', fresh: true };
const score = { tries: 0, caught: 0, record: 0 };
let result = null; // чем закончилась последняя попытка: { ...chase(), plan }

export function trickScreen() {
  const form = el('form.trick-plan', { onsubmit: event => { event.preventDefault(); send(); } }),
    place = el('div.trick-result', { 'aria-live': 'polite' });
  const drawForm = () => fill(form, SLIDERS.map(slider),
    el(
      'div.trick-pick', null, el('span', null, 'Счета посредников'),
      choice('Счета посредников', MULES, plan.fresh, fresh => { plan.fresh = fresh; drawForm(); })
    ),
    el(
      'div.trick-pick', null, el('span', null, 'Где забрать деньги'),
      choice('Где забрать деньги', ENDS, plan.end, end => { plan.end = end; drawForm(); })
    ),
    el('button.main', { type: 'submit' }, 'Увести деньги'));
  const send = () => {
    result = { ...chase(plan, 1 + Math.floor(Math.random() * 900_000)), plan: { ...plan } };
    score.tries++;
    if (result.bark || result.late) score.caught++; else score.record = Math.max(score.record, result.got);
    const toResult = () => place.scrollIntoView({ block: narrow() ? 'start' : 'nearest', behavior: 'smooth' }); // на телефоне ответ ниже кнопки
    fill(place, outcome(toResult));
    shown();
    toResult();
  };
  drawForm();
  fill(
    place,
    result ? outcome() : el(
      'div.trick-waits', null, hound('sit'), el('p.hint', null, 'Пёс ещё ничего не знает. Он увидит переводы по одному, как в жизни.')
    )
  );
  return el('section.page', null,
    el('header.page-head', null, el('h1', null, 'Обмани пса')),
    el('p.lead', null, 'Представьте, что мошенник это вы. Придумайте, как увести деньги из выдуманного города, а пёс попробует вас поймать.'),
    el('div.trick', null, form, place));
}

function slider({ id, title, list, say }) {
  const value = el('b', null, say(plan[id]));
  const input = el('input', {
    type: 'range', min: 0, max: list.length - 1, value: list.indexOf(plan[id]), 'aria-label': title, 'aria-valuetext': say(plan[id]),
    'data-slider': id,
    oninput: () => { plan[id] = list[input.value]; value.textContent = say(plan[id]); input.setAttribute('aria-valuetext', say(plan[id])); },
  });
  return el('label', null, el('span', null, title, value), input);
}

/**
 * Сначала пёс пробегает по переводам, потом видно, чем всё кончилось. after: что сделать, когда добежит. Без него это уже
 * показывали, бежать незачем.
 */
function outcome(after) {
  const { own, bark } = result,
    words = el(
      'div.trick-words', { hidden: Boolean(after) }, verdict(), scoreLine(),
      el('button', { type: 'button', onclick: openTown }, icon('cases'), 'Открыть этот город')
    );
  const way = race(own.length, bark ? bark.step : null);
  if (after) whenShown(() => way.run().then(() => { words.hidden = false; after(); })); else way.finish();
  return [way.node, words];
}

function verdict() {
  const { own, bark, late, top, got, rest, plan: { sum } } = result, first = own[0], last = own.at(-1);
  if (bark) {
    return [
      el('h2', null, bark.step ? `Поймал на ${bark.step + 1}-м переводе из ${own.length}` : 'Поймал на первом же переводе'),
      el('p', null, `Вас выдало вот что: ${lowerFirst(bark.why)}.`),
      facts([took(first.time, bark.row.time), 'прошло', bark.step], [money(rest), 'ещё не дошли до вас', rest], [
        took(bark.row.time, last.time), 'оставалось до конца', bark.row !== last,
      ]),
    ];
  }
  if (late) return [
    el('h2', null, 'Сразу промолчал, но потом нашёл'),
    el('p', null, `Когда пришли все переводы, стало видно: ${lowerFirst(top.risk.reasons[0].text)}.`),
  ];
  return [
    el('h2', null, 'Вы обманули пса'),
    el('p', null, top.risk.score < NOTICED ? 'Ни один перевод не показался ему странным: суммы обычные, а деньги подолгу лежали.'
      : `Самое странное, что он заметил: ${lowerFirst(top.risk.reasons[0].text)}. Это риск ${top.risk.score}, а лает он с ${SUSPICIOUS}.`),
    facts(
      [took(first.time, last.time), 'деньги были в пути', true], [money(sum - got), 'забрали посредники', true], [money(got), 'дошло до вас', true]
    ),
    el('p.hint', null, 'Это и есть цена обмана: чтобы пройти тихо, приходится брать мало и долго ждать. А хозяин денег в это время звонит в банк.'),
  ];
}

const facts = (...list) => el(
  'dl.facts', null, list.filter(([, , need]) => need).map(([value, name]) => el('div', null, el('dt', null, name), el('dd', null, value)))
);

const scoreLine = () => el('p.hint', null, `Вы пробовали ${times(score.tries)}, пёс поймал ${times(score.caught)}.`,
  score.record > 0 && ` Самое большое, что прошло мимо него: ${money(score.record)}.`);

/** Тот же город целиком: можно посмотреть путь, пустить пса по следу и прочитать причины. */
async function openTown() {
  const { town, bark, top } = result;
  if (!(await mayReplace())) return;
  openRows(town.rows, 'Ваша схема');
  open('row', (bark?.row ?? top).id);
}
