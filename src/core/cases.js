// Дела: каждую найденную схему превращаем в понятную карточку с заголовком, историей и советом.
import {
  clock, day, duration, gap, money, number, people, percent, plural, share, times, took, transfers,
} from './words.js';
import { distinct, groupBy, highest, total } from './ledger.js';
import { moneyTracker } from './money-now.js';
import { NOSE } from './nose.js';
import { sentFirst } from './roles.js';
import { bills, repeated, steps, wentAll } from './signs/copy.js';

export function describeCases(found, book) {
  const moneyNow = moneyTracker(found, book);
  const cases = found.map(item => {
    const { rows } = item, accounts = [...new Set(rows.flatMap(row => [row.from, row.to]))];
    const card = TEXT[item.kind](item, rows, book), score = highest(rows, row => row.risk.score);
    return {
      ...item, ...card, accounts, score, now: moneyNow(rows),
      name: `${card.title}, ${day(rows[0].time)}`,
      // самый подозрительный перевод: его причины объясняют оценку дела
      top: rows.find(row => row.risk.score === score),
      start: rows[0].time, end: rows.at(-1).time,
      amount: card.amount ?? highest(rows, row => row.amount),
      when: `${day(rows[0].time)}, ${clock(rows[0].time)}`,
    };
  });
  // риск одинаковый: выше то дело, где больше счетов
  cases.sort((a, b) => b.score - a.score || b.accounts.length - a.accounts.length || b.amount - a.amount);
  cases.forEach((item, i) => { item.number = i + 1; for (const row of item.rows) (row.cases ??= []).push(item); });
  return cases;
}

const span = rows => took(rows[0].time, rows.at(-1).time);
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

const cashOut = rows => (rows.at(-1).channel === 'atm' ? ' В конце деньги ушли через банкомат.' : '');
export const askOwner = row => `Спросите владельца ${row.from}, сам ли он отправил ${money(row.amount)}`;

const TEXT = {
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
  ring: ({ hub, fee }, rows) => (hub ? {
    title: `Туда и обратно: ${people(rows.length / 2)}`,
    story: `Счёт ${hub} отправил деньги, а ${people(rows.length / 2)} вернули их, и каждый оставил себе ${percent(fee)}. Похоже на плату за то, чтобы прогнать деньги через свой счёт.`,
    ask: `Узнайте у владельца ${hub}, за что люди оставляли себе ${percent(fee)}`,
    amount: total(rows.filter(row => row.from === hub)),
  } : {
    title: `Кольцо: ${plural(rows.length, 'счёт', 'счёта', 'счетов')}`,
    story: `${money(rows[0].amount)} прошли по кругу, и через ${span(rows)} на счёт ${rows[0].from} вернулось ${money(rows.at(-1).amount)}. Обычно так деньги не ходят.`,
    ask: `Узнайте у владельца ${rows[0].from}, зачем деньги ходили по кругу`,
  }),
  collector: ({ hub }, rows) => {
    const income = rows.filter(row => row.to === hub), out = rows.filter(row => row.from === hub);
    const payers = people(distinct(income, 'from'));
    return {
      title: `Сборщик: ${payers}`,
      story: `На счёт ${hub} за ${span(income)} прислали деньги ${payers}, всего ${money(total(income))}. `
        + (
          out.length
            ? `Потом ${share(total(out), total(income))} ушло дальше.${cashOut(rows)}`
            : 'Такие суммы в этом файле редкость, а пришли они друг за другом, будто по команде.'),
      ask: `Спросите тех, кто платил на ${hub}, за что они платили`,
      amount: total(income),
    };
  },
  bait: ({ hub, till = hub, given }, rows) => {
    const back = rows.filter(row => row.to === till);
    const caught = people(distinct(back, 'from'));
    return {
      title: `Наживка: ${caught}`,
      story: `Счёт ${hub} раздал ${money(total(given))}, а ${caught} ${till === hub ? 'вернули ему' : `отправили на счёт ${till}`} ${money(total(back))}. Так заманивают в «инвестиции»: сначала показывают лёгкую прибыль.`,
      ask: `Спросите тех, кто платил на ${till}, что им обещали`,
      amount: total(back),
    };
  },
  pyramid: ({ hub, next }, rows, book) => {
    const income = rows.filter(row => row.to === hub), back = rows.filter(row => row.from === hub);
    const more = rows.filter(row => next.includes(row.to));
    const paid = new Set(book.get(hub).out.map(row => row.to)); // кому этот счёт хоть что-то вернул
    const empty = distinct(income.filter(row => !paid.has(row.from)), 'from');
    return {
      title: `Пирамида: ${people(distinct(rows.filter(row => row.to === hub), 'from'))}`,
      story: `На счёт ${hub} принесли ${money(total(income))}, а ${people(distinct(back, 'to'))} получили обратно с прибылью ${money(total(back))}. `
        + `Платят им деньгами следующих. ${empty ? `${people(empty)} пока не получили ничего.` : 'Когда новых людей не станет, платить будет нечем.'}${more.length ? ` Потом они принесли ещё ${money(total(more))} на ${next.join(' и ')}.` : ''}`,
      ask: `Спросите тех, кто платил на ${hub}, какую прибыль им обещали`,
      amount: total(income) + total(more),
    };
  },
  pack: (item, rows) => {
    const receivers = distinct(rows, 'to');
    const payers = [...groupBy(rows, row => row.to).values()].map(own => distinct(own, 'from'));
    const same = Math.min(...payers) === distinct(rows, 'from'); // каждому получателю заплатили все
    const senders = plural(distinct(rows, 'from'), 'счёт', 'счёта', 'счетов');
    return {
      title: `Стая: ${senders}`,
      story: `${senders} за ${span(rows)} ${same
        ? `заплатили одним и тем же ${plural(receivers, 'человеку', 'людям', 'людям')}`
        : `платили общим получателям: их ${receivers}, и каждому прислали деньги хотя бы ${plural(Math.min(...payers), 'счёт', 'счёта', 'счетов')} из этих`}, всего ${money(total(rows))}. `
        + 'Похоже, всеми счетами управляет один человек.',
      ask: `Узнайте у владельца ${rows[0].from}, кто ещё пользуется его счётом`,
      amount: total(rows),
    };
  },
  copy: ({ way }, rows) => {
    const paid = repeated(rows, way), senders = distinct(paid, 'from'), who = people(senders), [{ from, to }] = rows;
    const story = {
      cards: () =>
        `С ${plural(senders, 'карты', 'карт', 'карт')} за ${span(rows)} заплатили в одном месте одно и то же: ${steps(rows)}. Так проверяют, работают ли украденные карты.`,
      prepay: () =>
        `${who} отправили одни и те же суммы одним и тем же счетам: ${steps(rows)}. ${wentAll(rows) ? '' : 'Кто-то прошёл не все шаги. '}Так тянут «предоплату»: каждый раз просят всё больше.`,
      bills: () =>
        `${who} отправили тем же получателям ровно те же суммы: ${bills(rows)}. Похоже, платежи за них составил кто-то один.`,
      probe: () =>
        `${who} отправили на счёт ${to} сначала мелочь, а потом крупные суммы, всего ${money(total(paid))}. Так проверяют доступ к чужому счёту, прежде чем забрать всё.`,
    }[way]();
    const ask = {
      cards: `Спросите владельца ${from}, где сейчас его карта`,
      prepay: `Спросите владельца ${from}, за что он платил и что ему обещали`,
      bills: `Спросите владельца ${from}, откуда у него эти счета на оплату`,
      probe: `Спросите владельца ${from}, сам ли он отправил деньги на счёт ${to}`,
    }[way];
    return { title: `Под копирку: ${who}`, story, ask, amount: total(paid) };
  },
  path: ({ first, last, walkers, small, big }, rows) => {
    const own = rows.filter(row => walkers.includes(row.from));
    return {
      title: `Тропа: ${people(walkers.length)}`,
      story: `${people(walkers.length)} прошли по одним и тем же счетам: сначала на ${first}, всего ${money(total(small))}, потом на ${last}, всего ${money(total(big))}. `
        + 'Чужие друг другу люди так не совпадают. Похоже, их вёл один и тот же мошенник.',
      ask: `Спросите владельца ${walkers[0]}, кто дал ему номер счёта ${last}`,
      amount: total(own),
    };
  },
  double: (item, rows) => {
    const [{ from, to }] = rows, payers = distinct(rows, 'from');
    if (payers > 1) return {
      title: `Дубль: ${people(payers)}`,
      story: `${people(payers)} заплатили в разных местах, а вскоре те же суммы ещё раз ушли на один счёт ${to}, всего ${money(total(rows))}. `
        + 'Похоже на лишнее списание с карты.',
      ask: `Спросите владельца ${from}, знает ли он про второе списание на ${to}`,
      amount: total(rows),
    };
    return {
      title: `Дубль: ${transfers(rows.length)}`,
      story: `Со счёта ${from} платили разным людям, а потом те же суммы ещё раз ушли на один счёт ${to}: ${times(rows.length)}, всего ${money(total(rows))}. `
        + 'Так бывает, когда внутри фирмы кто-то проводит платёж второй раз, уже себе.',
      ask: `Сверьте с владельцем ${from}, за что он ${times(rows.length)} платил счёту ${to}`,
      amount: total(rows),
    };
  },
  exchange: ({ desks, paid, fee }, rows) => {
    const came = rows.filter(row => paid.includes(row.id)), [first, second] = desks;
    const turns = came.some(row => row.to === second)
      ? `Люди платят на счёт ${first} или ${second}, а другой из этих двух счетов вскоре отправляет`
      : `Люди платят на счёт ${first}, а счёт ${second} вскоре отправляет`;
    return {
      title: `Обменник: ${plural(paid.length, 'сделка', 'сделки', 'сделок')}`,
      story: `${turns} столько же без ${percent(fee)} кому-то ещё. Так было ${times(paid.length)}, на ${money(total(came))}, и комиссия каждый раз одна и та же. `
        + 'Похоже на подпольный обменник: деньги передают мимо банка.',
      ask: `Узнайте у владельца ${first}, как он связан со счётом ${second}`,
      amount: total(came),
    };
  },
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
      : item.rush
      ? [
        `Крупные переводы подряд: ${count}`,
        'Каждый намного больше обычного. Возможно, счётом управляет кто-то другой.',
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
