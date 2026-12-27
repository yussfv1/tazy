// Истории дел, где всё началось с одного счёта: цепочка, ромб, дробление, ночная серия, телепорт, крупная сумма.
import { clock, day, duration, gap, money, number, people, plural, took, transfers } from './words.js';
import { distinct, groupBy, highest, total } from './ledger.js';
import { NOSE } from './nose.js';
import { sentFirst } from './roles.js';

export const span = rows => took(rows[0].time, rows.at(-1).time);
/** Сколько счетов только передали деньги дальше. */
const middlemen = rows => distinct(rows.filter(row => rows.some(item => item.from === row.to)), 'to');

function longestStop({ next }, rows) {
  const ends = new Set(rows.filter(row => !next[row.id].length).map(row => row.to));
  if (ends.size > 1) return `Дальше след теряется сразу на ${plural(ends.size, 'счёте', 'счетах', 'счетах')}.`;
  const timeOf = new Map(rows.map(row => [row.id, row.time]));
  const longest = highest(rows, row => Math.max(0, ...next[row.id].map(id => gap(row.time, timeOf.get(id)))));
  return longest > NOSE.chain.pairWait
    ? `Дольше всего они пролежали на одном счёте ${duration(longest)}.`
    : 'Нигде деньги не задержались.';
}

export const cashOut = rows => (rows.at(-1).channel === 'atm' ? ' В конце деньги ушли через банкомат.' : '');
export const askOwner = row => `Спросите владельца ${row.from}, сам ли он отправил ${money(row.amount)}`;

export const TRAIL = {
  chain: (item, rows) => {
    const branches = distinct(rows.filter(row => row.from === rows[0].from), 'to');
    const passed = plural(middlemen(rows), 'счёт', 'счёта', 'счетов');
    const way = branches > 1
      ? `разошлись на ${plural(branches, 'часть', 'части', 'частей')} и прошли через ${passed}`
      : `прошли через ${passed}`;
    return {
      title: `Цепочка: ${transfers(rows.length)}`,
      story: `${money(sentFirst(rows))} за ${span(rows)} ${way}. ${longestStop(item, rows)}${cashOut(rows)}`,
      ask: askOwner(rows[0]),
      amount: sentFirst(rows),
    };
  },
  diamond: (item, rows) => ({
    title: `Ромб: ${transfers(rows.length)}`,
    story: `${money(sentFirst(rows))} разделили на части, провели через разные счета и за ${span(rows)} снова собрали вместе. `
      + 'Так прячут, что это одни и те же деньги.',
    ask: askOwner(rows[0]),
    amount: sentFirst(rows),
  }),
  split: (item, rows) => ({
    title: `Дробление: ${transfers(rows.length)}`,
    story: `${money(total(rows))} отправили кусками чуть ниже круглой суммы за ${span(rows)}, `
      + `${distinct(rows, 'from') > 1 ? `от ${plural(distinct(rows, 'from'), 'человека', 'человек', 'человек')}, ` : ''}`
      + (
        distinct(rows, 'to') > 1
          ? `на ${plural(distinct(rows, 'to'), 'счёт', 'счёта', 'счетов')}.`
          : `и всё на один счёт ${rows[0].to}.`),
    ask: `Узнайте у владельца ${rows[0].from}, почему сумму разделили`,
    amount: total(rows),
  }),
  night: (item, rows) => ({
    title: `Ночная серия: ${transfers(rows.length)}`,
    story: `В ${clock(rows[0].time)} со счёта ${rows[0].from} начали уходить деньги: `
      + `${transfers(rows.length)} разным людям за ${span(rows)}, всего ${money(total(rows))}.`,
    ask: `Свяжитесь с владельцем ${rows[0].from}: возможно, счётом управляет кто-то другой`,
    amount: total(rows),
  }),
  fan: (item, rows) => ({
    title: `Веер: ${people(distinct(rows, 'to'))}`,
    story: `Со счёта ${rows[0].from} за ${span(rows)} ушло ${money(total(rows))}, и сразу ${people(distinct(rows, 'to'))}. `
      + 'Раньше он никому из них не платил.',
    ask: `Спросите владельца ${rows[0].from}, кто попросил его отправить деньги этим людям`,
    amount: total(rows),
  }),
  teleport: ({ km, away, edge: [first, next] }) => ({
    title: `Телепорт: ${first.city} и ${next.city}`,
    story: `С одного счёта заплатили в городе ${first.city}, а через ${took(first.time, next.time)} в городе ${next.city}. `
      + `Между ними ${number(km)} км, так быстро не доехать.${away.length > 1 ? ` ${elsewhere(away)}` : ''}`,
    ask: `Спросите владельца ${first.from}, где он был ${day(first.time)} и у него ли карта`,
    amount: total(away),
  }),
  amount: (item, rows, book) => {
    const row = rows.reduce((best, other) => (other.amount > best.amount ? other : best)), { out } = book.get(row.from);
    const before = out.slice(0, out.indexOf(rows[0])), count = transfers(rows.length), many = rows.length > 1;
    const receivers = plural(distinct(rows, 'to'), 'счёт', 'счёта', 'счетов');
    const [title, odd] = item.pieces
      ? [`Крупная сумма по частям: ${count}`, 'Похоже на одну сумму, которую отправили по частям.']
      : item.rush || item.series
      ? [
        `Крупные переводы подряд: ${count}`,
        `${item.rush ? 'Каждый' : 'Это'} намного больше обычного. Возможно, счётом управляет кто-то другой.`,
      ]
      : [many ? `Необычно крупная сумма: ${count}` : 'Необычно крупный перевод',
        highest(before, other => other.amount) < row.amount
          ? 'Раньше он таких сумм не отправлял.'
          : 'Обычно он отправляет намного меньше.'];
    return {
      title, odd, ask: askOwner(row), amount: total(rows),
      story: `Со счёта ${row.from} ушло ${money(total(rows))}${many ? ` за ${span(rows)}, ${count} на ${receivers}` : ''}. ${odd}`,
    };
  },
  mixed: (item, [row]) => ({
    title: 'Много странностей сразу',
    story: `Со счёта ${row.from} на счёт ${row.to} ушло ${money(row.amount)}. Каждая странность здесь небольшая, но их несколько.`,
    odd: 'Здесь сразу несколько странностей.', ask: askOwner(row),
  }),
};

/** Сколько потратили не в своём городе: по каждому городу отдельно. */
function elsewhere(rows) {
  const cities = [...groupBy(rows, row => row.city)].map(([city, own]) => `${city}, ${money(total(own))}`);
  return cities.length > 1
    ? `Платили в разных городах: ${cities.join('; ')}.`
    : `Всего не в своём городе ушло ${money(total(rows))}.`;
}
