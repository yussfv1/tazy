// Слова в письмах ночного сторожа. Сумм и номеров счетов в них нет, пока человек сам не разрешит: почту могут увидеть и другие.
import { clock, dayAndClock, lowerFirst, plural, transfers } from '../../src/core/words.js';
import { alarmText } from '../../src/dog/talk.js';

const MOST = 10; // больше случаев в одно письмо не пишем: их проще посмотреть в приложении
const STEPS = 6; // и больше шагов одного пути тоже
const MEANS = {
  chain: 'Деньги быстро идут через несколько счетов и нигде не задерживаются.',
  ring: 'Деньги прошли по кругу и вернулись туда, откуда вышли.',
  diamond: 'Сумму разделили на части, а потом собрали снова.',
  collector: 'Много людей прислали деньги на один счёт.',
  split: 'Большую сумму отправили кусками, чуть ниже круглой.',
  fan: 'Один счёт за сутки отправил крупные суммы сразу многим новым людям.',
  bait: 'Людям сначала прислали немного денег, а потом они сами отправили туда намного больше.',
  pyramid: 'Первым людям платят прибыль деньгами тех, кто пришёл позже.',
  copy: 'Разные люди отправляют одним и тем же получателям ровно те же суммы.',
  double: 'Те же суммы вскоре заплатили ещё раз, и все на один счёт.',
  swap: 'Люди платили каждый своему получателю, а теперь те же суммы идут на один новый счёт.',
  exchange: 'Одному счёту платят, а другой вскоре отдаёт почти столько же.',
  pack: 'Несколько счетов подряд платят одним и тем же людям.',
  path: 'Чужие друг другу люди по очереди платят на одни и те же счета, и второй раз намного больше.',
  night: 'Ночью со счёта подряд ушло несколько переводов разным людям.',
  teleport: 'Один счёт за короткое время оказался в двух далёких городах.',
  amount: 'Сумма крупная и для этого счёта необычная.',
  mixed: 'Сразу несколько странностей в одном переводе.',
};
const NO_LINKS = 'В письмах Тазы не бывает ссылок и вложений. Если они есть, письмо не от нас.';
const END = 'Оценка показывает, куда посмотреть, и не доказывает вину. Решение принимает человек.';
const say = alarm => alarmText(alarm).map(part => part.strong ?? part.wide ?? part).join('');
const cases = count => plural(count, 'опасный случай', 'опасных случая', 'опасных случаев');

/** Деньги шли дальше по очереди: «A → B → C». От одного сразу многим: «A → B, C, D». Иначе называем каждый перевод. */
export function pathOf(trail) {
  if (trail.every((step, i) => !i || step.from === trail[i - 1].to)) return [trail[0].from, ...trail.map(step => step.to)].join(' → ');
  const names = key => [...new Set(trail.map(row => row[key]))], senders = names('from'), receivers = names('to');
  if (senders.length === 1) return `${senders[0]} → ${some(receivers)}`;
  if (receivers.length === 1) return `${some(senders)} → ${receivers[0]}`;
  return some([...new Set(trail.map(row => `${row.from} → ${row.to}`))]);
}
const some = list => `${list.slice(0, STEPS).join(', ')}${list.length > STEPS ? ` и ещё ${list.length - STEPS}` : ''}`;

/** Одна тревога: что это, когда и, если можно, подробности с числами. told: переводы, о которых пёс уже писал. */
function story(alarm, { numbers, told }) {
  const { item, row, trail, next } = alarm, known = [...item.rows, ...trail].some(({ id }) => told.has(id));
  return {
    score: item.score, name: lowerFirst(item.title), known, title: `${item.title}, ${dayAndClock(row.time)}`,
    lines: [
      known && 'Об этом следе я уже писал, теперь он продолжился.',
      numbers ? say(alarm) : MEANS[item.kind],
      numbers && trail.length > 1 && `Путь: ${pathOf(trail)}.`,
      next && !(numbers && trail.length === 1) && `Дальше деньги, похоже, уйдут около ${clock(next.time)}.`, // о первом переводе это уже сказано выше
      numbers && `Что сделать: ${lowerFirst(item.ask)}.`,
    ].filter(Boolean),
  };
}

/** Пёс залаял. alarms: одна или несколько тревог, самая опасная будет сверху. */
export function alarmLetter(alarms, { numbers = false, told = new Set() } = {}) {
  const list = [...alarms].sort((a, b) => b.item.score - a.item.score).map(alarm => story(alarm, { numbers, told })), [top] = list;
  const what = list.length > 1
    ? `${cases(list.length)}, риск до ${top.score}`
    : `${top.name}${top.known ? ', след продолжился' : ''}, риск ${top.score}`;
  return letter({
    subject: `Пёс залаял: ${what}`, stories: list.slice(0, MOST),
    after: [
      list.length > MOST && `И ещё ${cases(list.length - MOST)}.`,
      'Откройте Тазы, раздел «Опасные»: там весь путь денег и что сделать.',
      !numbers && 'Суммы и номера счетов в письме спрятаны, так вы разрешили.', NO_LINKS, END,
    ],
  });
}

/** Пёс заступил на пост. Заодно человек видит, что письма доходят. */
export const firstLetter = ({ count, found }) => letter({
  subject: 'Пёс заступил на пост',
  before: [
    `Сейчас в таблице ${transfers(count)}. Когда придёт опасный, сразу напишу.`,
    found && `В ней уже есть ${plural(found, 'дело', 'дела', 'дел')}: загляните в приложение.`,
  ],
  after: [NO_LINKS],
});

/** Утреннее письмо. Если его нет, значит ночью сторож не работал. */
export const morningLetter = ({ came, barked, lost = 0, blind = 0 }) => letter({
  subject: barked ? `Доброе утро! За сутки лаял ${plural(barked, 'раз', 'раза', 'раз')}`
    : `Доброе утро! ${blind ? 'Не могу прочитать таблицу' : lost ? 'Прочитал не всю таблицу' : 'Всё спокойно'}`,
  before: [
    blind > 0 && `${blind > 1 ? `${plural(blind, 'таблица', 'таблицы', 'таблиц')} сейчас не читаются` : 'Таблица сейчас не читается'}, и новые переводы `
      + 'оттуда я не проверяю. Откройте её в Тазы: приложение скажет, что не так.',
    came ? `За сутки пришло: ${transfers(came)}.` : blind ? 'Других новых переводов за сутки не было.' : 'За сутки новых переводов не было.',
    barked ? 'О каждой тревоге я уже написал отдельно.' : came > 0 && 'Опасных среди них нет.',
    lost > 0 && `${plural(lost, 'строку', 'строки', 'строк')} в таблице я не прочитал: там ошибка. Откройте файл в Тазы, в разделе «Переводы» видно, что в них не так.`,
  ],
  after: ['Я на посту. Если утром такого письма нет, значит компьютер был выключен.'],
});

function letter({ subject, before = [], stories = [], after }) {
  const [head, tail] = [before, after].map(lines => lines.filter(Boolean));
  const text = [
    'Гав! Это Тазы.', ...head, ...stories.flatMap(({ title, score, lines }) => ['', `${title}. Риск ${score} из 100.`, ...lines]), '', ...tail,
  ].join('\n');
  const html = [
    '<div style="max-width:520px;font:16px/1.5 Segoe UI,Roboto,Arial,sans-serif;color:#15181e">',
    p('Гав! Это Тазы.', 'font-size:20px;font-weight:700'), ...head.map(line => p(line)), ...stories.map(card),
    ...tail.map(line => p(line, 'color:#5a6270;font-size:14px')), '</div>',
  ].join('');
  return { subject: plain(subject), text: plain(text), html: plain(html) };
}

const p = (line, style = '') => `<p style="margin:0 0 10px;${style}">${safe(line)}</p>`;
const card = ({ title, score, lines }) => `<div style="margin:0 0 14px;padding:14px 16px;border:1px solid #e2e5ea;border-radius:12px">
<p style="margin:0 0 6px;font-weight:700"><span style="margin-right:10px;font-size:24px;color:#bd3915">${score}</span>${safe(title)}</p>
${lines.map(line => p(line)).join('')}</div>`;

const plain = text => text.replaceAll('\u00A0', ' ');
const SIGNS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const safe = text => String(text).replace(/[&<>"]/g, sign => SIGNS[sign]); // номера пришли из чужого файла
