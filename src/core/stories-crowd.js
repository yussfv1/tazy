// Истории дел, где в схеме сразу много людей: сборщик, пирамида, стая, обменник и другие.
import { few, money, people, percent, plural, share, times, toPeople, transfers } from './words.js';
import { distinct, groupBy, total } from './ledger.js';
import { bills, repeated, steps, wentAll } from './signs/copy.js';
import { cashOut, span } from './stories.js';

const MAX_STOPS = 5; // сколько счетов дороги называем
const into = (rows, id) => rows.filter(row => row.to === id);
const outOf = (rows, id) => rows.filter(row => row.from === id);

export const CROWD = {
  ring: (item, rows) => (item.till ? pot : item.hub ? thereAndBack : ring)(item, rows),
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
      story: `Счёт ${hub} раздал ${money(total(given))}, а ${caught} ${till === hub ? 'вернули ему' : `отправили на счёт ${till}`} `
        + `${money(total(back))}. Так заманивают в «инвестиции»: сначала показывают лёгкую прибыль.`,
      ask: `Спросите тех, кто платил на ${till}, что им обещали`,
      amount: total(back),
    };
  },
  pyramid: (item, rows, book) => (item.interest ? interest : pyramid)(item, rows, book),
  pack: (item, rows) => {
    const receivers = distinct(rows, 'to');
    const payers = [...groupBy(rows, row => row.to).values()].map(own => distinct(own, 'from'));
    const same = Math.min(...payers) === distinct(rows, 'from'); // каждому получателю заплатили все
    const senders = plural(distinct(rows, 'from'), 'счёт', 'счёта', 'счетов');
    return {
      title: `Стая: ${senders}`,
      story: `${senders} за ${span(rows)} ${same
        ? `заплатили одним и тем же ${toPeople(receivers)}`
        : `платили общим получателям: их ${receivers}, и каждому прислали деньги хотя бы `
          + `${plural(Math.min(...payers), 'счёт', 'счёта', 'счетов')} из этих`}, всего ${money(total(rows))}. `
        + 'Похоже, всеми счетами управляет один человек.',
      ask: `Узнайте у владельца ${rows[0].from}, кто ещё пользуется его счётом`,
      amount: total(rows),
    };
  },
  copy: ({ way }, rows) => {
    const paid = repeated(rows, way), senders = distinct(paid, 'from'), who = people(senders), [{ from, to }] = rows;
    // после пробы с тех же счетов забирали и на другие
    const lost = rows.filter(row => paid.some(own => own.from === row.from));
    const also = lost.filter(row => !paid.includes(row));
    const story = {
      cards: () =>
        `С ${plural(senders, 'карты', 'карт', 'карт')} за ${span(rows)} заплатили в одном месте одно и то же: ${steps(rows)}. `
          + 'Так проверяют, работают ли украденные карты.',
      prepay: () =>
        `${who} отправили одни и те же суммы одним и тем же счетам: ${steps(rows)}. `
          + `${wentAll(rows) ? '' : 'Кто-то прошёл не все шаги. '}Так тянут «предоплату»: каждый раз просят всё больше.`,
      bills: () =>
        `${who} отправили тем же получателям ровно те же суммы: ${bills(rows)}. Похоже, платежи за них составил кто-то один.`,
      probe: () =>
        `${who} отправили на счёт ${to} сначала мелочь, а потом крупные суммы, всего ${money(total(paid))}. `
          + (also.length ? `Ещё ${money(total(also))} в те же часы ушли от них ` : '')
          + (also.length ? `${distinct(also, 'to') > 1 ? 'на другие счета' : `на счёт ${also[0].to}`}. ` : '')
          + 'Так проверяют доступ к чужому счёту, прежде чем забрать всё.',
    }[way]();
    const ask = {
      cards: `Спросите владельца ${from}, где сейчас его карта`,
      prepay: `Спросите владельца ${from}, за что он платил и что ему обещали`,
      bills: `Спросите владельца ${from}, откуда у него эти счета на оплату`,
      probe: `Спросите владельца ${from}, сам ли он отправил деньги на счёт ${to}`,
    }[way];
    return { title: `Под копирку: ${who}`, story, ask, amount: total(lost) };
  },
  path: (item, rows) => (item.stops ? route : path)(item, rows),
  double: ({ again }, all) => {
    const rows = again, [{ from, to }] = rows, payers = distinct(rows, 'from'), bought = into(all, from);
    if (bought.length) return {
      title: `Двойной возврат: ${plural(bought.length, 'покупка', 'покупки', 'покупок')}`,
      story: `Счёт ${from} вернул покупателям деньги за ${plural(bought.length, 'покупку', 'покупки', 'покупок')}, `
        + `а вскоре те же суммы ещё раз ушли на один счёт ${to}: ${times(rows.length)}, всего ${money(total(rows))}. `
        + 'Так бывает, когда внутри фирмы кто-то проводит возврат второй раз, уже себе.',
      ask: `Сверьте с владельцем ${from}, за что он ${times(rows.length)} платил счёту ${to}`,
      amount: total(rows),
    };
    if (payers > 1) return {
      title: `Дубль: ${people(payers)}`,
      story: `${people(payers)} заплатили в разных местах, а вскоре те же суммы ещё раз ушли на один счёт ${to}, всего ${money(total(rows))}. `
        + 'Похоже на лишнее списание с карты.',
      ask: `Спросите владельца ${from}, знает ли он про второе списание на ${to}`,
      amount: total(rows),
    };
    return {
      title: `Дубль: ${transfers(rows.length)}`,
      story: `Со счёта ${from} платили разным людям, а потом те же суммы ещё раз ушли на один счёт ${to}: `
        + `${times(rows.length)}, всего ${money(total(rows))}. `
        + 'Так бывает, когда внутри фирмы кто-то проводит платёж второй раз, уже себе.',
      ask: `Сверьте с владельцем ${from}, за что он ${times(rows.length)} платил счёту ${to}`,
      amount: total(rows),
    };
  },
  swap: ({ hub }, rows) => {
    const paid = into(rows, hub), out = outOf(rows, hub), who = people(distinct(paid, 'from'));
    return {
      title: `Подмена: ${who}`,
      story: `${who} раньше платили каждый своему получателю, а потом те же суммы отправили на один счёт ${hub}, всего ${money(total(paid))}. `
        + (out.length ? `Оттуда ${share(total(out), total(paid))} ушло дальше.${cashOut(rows)} ` : '')
        + 'Похоже, людям прислали чужие реквизиты.',
      ask: `Спросите владельца ${paid[0].from}, кто сказал ему платить на ${hub}, и сверьте реквизиты с прежним получателем`,
      amount: total(paid),
    };
  },
  exchange: ({ desks, paid, fee }, rows) => {
    const came = rows.filter(row => paid.includes(row.id)), [first, second] = desks;
    const turns = came.some(row => row.to === second)
      ? `Люди платят на счёт ${first} или ${second}, а другой из этих двух счетов вскоре отправляет`
      : `Люди платят на счёт ${first}, а счёт ${second} вскоре отправляет`;
    // деньги вернули тем же людям: на бумаге они ничего не купили и ни за что не платили
    const same = rows.every(row => paid.includes(row.id) || came.some(own => own.from === row.to));
    return {
      title: `Обменник: ${plural(paid.length, 'сделка', 'сделки', 'сделок')}`,
      story: `${turns} столько же без ${percent(fee)} ${same ? 'им же' : 'кому-то ещё'}. Так было ${times(paid.length)}, `
        + `на ${money(total(came))}, и комиссия каждый раз одна и та же. `
        + 'Похоже на подпольный обменник: деньги передают мимо банка.',
      ask: `Узнайте у владельца ${first}, как он связан со счётом ${second}`,
      amount: total(came),
    };
  },
};

const ring = (item, rows) => ({
  title: `Кольцо: ${plural(rows.length, 'счёт', 'счёта', 'счетов')}`,
  story: `${money(rows[0].amount)} прошли по кругу, и через ${span(rows)} на счёт ${rows[0].from} `
    + `вернулось ${money(rows.at(-1).amount)}. Обычно так деньги не ходят.`,
  ask: `Узнайте у владельца ${rows[0].from}, зачем деньги ходили по кругу`,
});

const thereAndBack = ({ hub, fee }, rows) => ({
  title: `Туда и обратно: ${people(rows.length / 2)}`,
  story: `Счёт ${hub} отправил деньги, а ${people(rows.length / 2)} вернули их, и каждый оставил себе ${percent(fee)}. `
    + 'Похоже на плату за то, чтобы прогнать деньги через свой счёт.',
  ask: `Узнайте у владельца ${hub}, за что люди оставляли себе ${percent(fee)}`,
  amount: total(outOf(rows, hub)),
});

/** Общая касса: сложились на один счёт, а вернулось со второго. */
function pot({ till, payer }, rows) {
  const bets = into(rows, till), back = outOf(rows, payer), who = people(distinct(bets, 'from'));
  return {
    title: `Общая касса: ${who}`,
    story: `${who} сложили на счёт ${till} ${money(total(bets))}. Деньги перешли на ${payer}, `
      + `а оттуда ${people(distinct(back, 'to'))} из них получили ${money(total(back))}. `
      + 'Так устроены подпольные казино и тотализаторы.',
    ask: `Узнайте у владельца ${till}, за что ему платили и как он связан со счётом ${payer}`,
    amount: total(bets),
  };
}

function pyramid({ hub, next }, rows, book) {
  const income = into(rows, hub), back = outOf(rows, hub), more = rows.filter(row => next.includes(row.to));
  const paid = new Set(book.get(hub).out.map(row => row.to)); // кому этот счёт хоть что-то вернул
  const empty = distinct(income.filter(row => !paid.has(row.from)), 'from');
  return {
    title: `Пирамида: ${people(distinct(income, 'from'))}`,
    story: `На счёт ${hub} принесли ${money(total(income))}, а ${people(distinct(back, 'to'))} получили обратно с прибылью ${money(total(back))}. `
      + 'Платят им деньгами следующих. '
      + (empty ? `${people(empty)} пока не получили ничего.` : 'Когда новых людей не станет, платить будет нечем.')
      + (more.length ? ` Потом они принесли ещё ${money(total(more))} на ${next.join(' и ')}.` : ''),
    ask: `Спросите тех, кто платил на ${hub}, какую прибыль им обещали`,
    amount: total(income) + total(more),
  };
}

/** Пирамида, где взнос не возвращают, а платят с него проценты. */
function interest({ hub }, rows) {
  const income = into(rows, hub), back = outOf(rows, hub);
  return {
    title: `Пирамида: ${people(distinct(income, 'from'))}`,
    story: `На счёт ${hub} принесли ${money(total(income))}. ${people(distinct(back, 'to'))} раз за разом получали оттуда `
      + `одинаковый процент, всего ${money(total(back))}, и приносили ещё больше. `
      + 'Похоже, проценты платят деньгами следующих вкладчиков.',
    ask: `Спросите тех, кто платил на ${hub}, какой доход им обещали`,
    amount: total(income),
  };
}

function path({ first, last, walkers, small, big }, rows) {
  return {
    title: `Тропа: ${people(walkers.length)}`,
    story: `${people(walkers.length)} прошли по одним и тем же счетам: сначала на ${first}, всего ${money(total(small))}, `
      + `потом на ${last}, всего ${money(total(big))}. `
      + 'Чужие друг другу люди так не совпадают. Похоже, их вёл один и тот же мошенник.',
    ask: `Спросите владельца ${walkers[0]}, кто дал ему номер счёта ${last}`,
    amount: total(rows.filter(row => walkers.includes(row.from))),
  };
}

/** Тропа из трёх счетов и длиннее. */
function route({ walkers, stops }, rows) {
  const sum = total(rows.filter(row => walkers.includes(row.from)));
  return {
    title: `Тропа: ${people(walkers.length)}`,
    story: `${people(walkers.length)} прошли по одним и тем же счетам в одном порядке: ${few(stops, MAX_STOPS)}. `
      + `С каждым шагом они отправляли всё больше, вместе ${money(sum)}. Если эти люди не знакомы, их вёл по шагам кто-то один.`,
    ask: `Спросите владельца ${walkers[0]}, кто дал ему эти номера счетов и знает ли он остальных`,
    amount: sum,
  };
}
