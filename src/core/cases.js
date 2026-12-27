// Дела: каждую найденную схему превращаем в понятную карточку с заголовком, историей и советом.
import { clock, day, duration, gap, money, number, people, plural, share, took, transfers } from './words.js';
import { distinct, highest, total } from './ledger.js';
import { moneyNow } from './money-now.js';
import { NOSE } from './nose.js';
import { sentFirst } from './roles.js';

export function describeCases(found, book) {
  const cases = found.map(item => {
    const { rows } = item, accounts = [...new Set(rows.flatMap(row => [row.from, row.to]))];
    const card = TEXT[item.kind](item, rows, book), score = highest(rows, row => row.risk.score);
    return {
      ...item, ...card, accounts, score, now: moneyNow(rows, book),
      name: `${card.title}, ${day(rows[0].time)}`,
      top: rows.find(row => row.risk.score === score), // самый подозрительный перевод: его причины объясняют оценку дела
      start: rows[0].time, end: rows.at(-1).time,
      amount: card.amount ?? highest(rows, row => row.amount),
      when: `${day(rows[0].time)}, ${clock(rows[0].time)}`,
    };
  });
  cases.sort((a, b) => b.score - a.score || b.accounts.length - a.accounts.length || b.amount - a.amount); // риск одинаковый: выше то дело, где больше счетов
  cases.forEach((item, i) => { item.number = i + 1; for (const row of item.rows) (row.cases ??= []).push(item); });
  return cases;
}

const span = rows => took(rows[0].time, rows.at(-1).time);
/** Сколько счетов только передали деньги дальше. */
const middlemen = rows => distinct(rows.filter(row => rows.some(item => item.from === row.to)), 'to');

function longestStop({ next }, rows) {
  const stuck = rows.find(row => !next[row.id].length && row !== rows.at(-1));
  if (stuck) return `Часть денег осталась на счёте ${stuck.to}.`;
  const times = new Map(rows.map(row => [row.id, row.time]));
  const longest = highest(rows, row => Math.max(0, ...next[row.id].map(id => gap(row.time, times.get(id)))));
  return longest > NOSE.chain.pairWait ? `Дольше всего они пролежали на одном счёте ${duration(longest)}.` : 'Нигде деньги не задержались.';
}

const cashOut = rows => (rows.at(-1).channel === 'atm' ? ' В конце деньги ушли через банкомат.' : '');
export const askOwner = row => `Спросите владельца ${row.from}, сам ли он отправил ${money(row.amount)}`;

const TEXT = {
  chain: (item, rows) => ({
    title: `Цепочка: ${transfers(rows.length)}`,
    story: `${money(rows[0].amount)} за ${span(rows)} прошли через ${plural(middlemen(rows), 'счёт', 'счёта', 'счетов')}. `
      + `${longestStop(item, rows)}${cashOut(rows)}`,
    ask: askOwner(rows[0]),
  }),
  diamond: (item, rows) => ({
    title: `Ромб: ${transfers(rows.length)}`,
    story: `${money(sentFirst(rows))} разделили на части, провели через разные счета и за ${span(rows)} снова собрали вместе. `
      + 'Так прячут, что это одни и те же деньги.',
    ask: askOwner(rows[0]),
    amount: sentFirst(rows),
  }),
  ring: (item, rows) => ({
    title: `Кольцо: ${plural(rows.length, 'счёт', 'счёта', 'счетов')}`,
    story: `${money(rows[0].amount)} прошли по кругу и через ${span(rows)} вернулись на счёт ${rows[0].from}. Обычным людям такой круг не нужен.`,
    ask: `Узнайте у владельца ${rows[0].from}, зачем деньги ходили по кругу`,
  }),
  collector: (item, rows) => {
    const counts = new Map();
    for (const row of rows) counts.set(row.to, (counts.get(row.to) ?? 0) + 1);
    const hub = [...counts].sort((a, b) => b[1] - a[1])[0][0];
    const income = rows.filter(row => row.to === hub), out = rows.filter(row => row.from === hub);
    const payers = people(distinct(income, 'from'));
    return {
      title: `Сборщик: ${payers}`,
      story: `На счёт ${hub} за ${span(income)} прислали деньги ${payers}, всего ${money(total(income))}. `
        + `Потом ${share(total(out), total(income))} ушло дальше.${cashOut(rows)}`,
      ask: `Спросите тех, кто платил на ${hub}, за что они платили`,
      amount: total(income), hub,
    };
  },
  bait: ({ hub }, rows) => {
    const back = rows.filter(row => row.to === hub), given = rows.filter(row => row.from === hub && back.some(({ from }) => from === row.to));
    const caught = people(distinct(back, 'from'));
    return {
      title: `Наживка: ${caught}`,
      story: `Счёт ${hub} раздал ${money(total(given))}, а ${caught} вернули ему ${money(total(back))}. Так заманивают в «инвестиции»: сначала показывают лёгкую прибыль.`,
      ask: `Спросите тех, кто платил на ${hub}, что им обещали`,
      amount: total(back),
    };
  },
  pack: (item, rows) => {
    const senders = plural(distinct(rows, 'from'), 'счёт', 'счёта', 'счетов');
    return {
      title: `Стая: ${senders}`,
      story: `${senders} за ${span(rows)} заплатили одним и тем же ${plural(distinct(rows, 'to'), 'человеку', 'людям', 'людям')}, всего ${money(total(rows))}. `
        + 'Похоже, всеми счетами управляет один человек.',
      ask: `Узнайте у владельца ${rows[0].from}, кто ещё пользуется его счётом`,
      amount: total(rows),
    };
  },
  split: (item, rows) => ({
    title: `Дробление: ${transfers(rows.length)}`,
    story: `${money(total(rows))} отправили кусками чуть ниже круглой суммы за ${span(rows)}, `
      + (distinct(rows, 'to') > 1 ? `на ${plural(distinct(rows, 'to'), 'счёт', 'счёта', 'счетов')}.` : `и всё на один счёт ${rows[0].to}.`),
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
  teleport: (item, rows) => ({
    title: `Телепорт: ${rows[0].city} и ${rows[1].city}`,
    story: `С одного счёта заплатили в городе ${rows[0].city}, а через ${took(rows[0].time, rows[1].time)} в городе ${rows[1].city}. `
      + `Между ними ${number(item.km)} км, так быстро не доехать.${rows.length > 2 ? ` Всего там ушло ${money(total(rows.slice(1)))}.` : ''}`,
    ask: `Спросите владельца ${rows[0].from}, где он был ${day(rows[0].time)} и у него ли карта`,
    amount: total(rows.slice(1)),
  }),
  amount: (item, [row], book) => {
    const { out } = book.get(row.from), before = out.slice(0, out.indexOf(row));
    const odd = highest(before, item => item.amount) < row.amount ? 'Раньше он таких сумм не отправлял.' : 'Обычно он отправляет намного меньше.';
    return { title: 'Необычно крупный перевод', story: `Со счёта ${row.from} ушло ${money(row.amount)}. ${odd}`, odd, ask: askOwner(row) };
  },
  mixed: (item, [row]) => ({
    title: 'Много странностей сразу',
    story: `Со счёта ${row.from} на счёт ${row.to} ушло ${money(row.amount)}. Каждая странность здесь небольшая, но их несколько.`,
    odd: 'Здесь сразу несколько странностей.', ask: askOwner(row),
  }),
};
