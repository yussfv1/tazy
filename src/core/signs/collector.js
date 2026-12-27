// Сборщик: много разных людей прислали деньги на один счёт, и большая часть вскоре ушла дальше.
import { money, people, share, took } from '../words.js';
import { between, eachWindow, distinct, fitting, sums, total } from '../ledger.js';
import { CALM, NOSE } from '../nose.js';

const MAIN = 0.2; // перевод мельче этой доли собранного это трата, а не вывод

export default {
  finds: [
    {
      id: 'collector', name: 'Сборщик', own: false, weight: NOSE.collector.weight,
      about: 'За двое или трое суток деньги прислали пять и больше разных людей, и ещё за сутки '
        + `${share(NOSE.collector.share, 1)} или больше ушло дальше. `
        + `Если деньги прошли насквозь быстро и их от ${money(NOSE.rush.minTotal)}, хватит и двух человек. `
        + 'Четверо прислали крупные суммы друг за другом? Тогда не важно, ушли ли деньги дальше.',
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row);
    const onward = row => free(row) && !book.get(row.to).shop; // покупка в магазине это не «ушло дальше»
    for (const account of book.accounts.values()) {
      if (account.shop) continue;
      const isSale = sellerOf(account, book);
      if (!account.hub) stream(account, free, onward, isSale, report);
      gather(account, NOSE.collector.period, free, onward, isSale, report);
      gather(account, NOSE.collector.slow, free, onward, isSale, report);
      if (!account.hub) rush(account, free, onward, isSale, book.scaled(NOSE.rush.minTotal), report);
      volley(account, free, book.typicalLarge * NOSE.volley.large, report);
      quietNotes(account, free, report);
    }
  },
};

/**
 * Продавец: покупатели из одного города платят понемногу, а выручку он и в другой день отправлял тем же людям.
 * Так рассчитываются с поставщиком. Сборщик бросает счёт после первого раза, а суммы у него крупные. Если он собирает
 * долго, его выдают люди: каждый заплатил один раз, и никто не вернулся. Большому магазину такое прощаем, если счёт
 * давний, а покупки мелкие. Ответ: проверка для одного сбора.
 */
function sellerOf({ in: all, out, once, age }, book) {
  const { again, large, check } = NOSE.collector.seller, most = book.typicalLarge * large;
  if (once && ((age ?? Infinity) < CALM.salary.age || middle(all) > book.scaled(check))) return () => false;
  const isRegular = paid => out.some(row => row.to === paid.to && Math.abs(row.time - paid.time) >= again);
  return (income, gone) =>
    distinct(income, 'city') === 1 && income.every(row => row.amount <= most) && gone.every(isRegular);
}

/** Обычная сумма: половина переводов меньше её. */
const middle = rows => rows.map(row => row.amount).sort((a, b) => a - b)[rows.length >> 1];

function gather(account, period, free, onward, isSale, report) {
  const income = account.in.filter(free), sum = sums(income);
  eachWindow(income, period, ['from'], (start, end, payers) => {
    const out = payers >= NOSE.collector.payers && whereItWent(account, income[end - 1].time, sum(start, end), onward);
    if (!out || isSale(income.slice(start, end), out)) return;
    openCase(income.slice(start, end), out, report);
    return end;
  });
}

/**
 * Собирают каждый день и каждый день выводят. В двое суток тогда попадает сразу несколько сборов, и доля ушедшего
 * кажется маленькой. Поэтому идём от вывода к выводу и смотрим, что пришло между ними.
 */
function stream(account, free, onward, isSale, report) {
  const { payers, slow, drain, share: least } = NOSE.collector;
  const moves = [...account.in.filter(free), ...account.out.filter(onward)]
    .sort((a, b) => a.time - b.time || (b.to === account.id) - (a.to === account.id));
  let pot = [], out = [], came = 0; // что пришло после прошлого вывода, чем это сейчас выводят и сколько всего пришло
  for (const row of moves) {
    if (row.to === account.id) { pot.push(row); came += row.amount; continue; }
    const fresh = pot.findIndex(paid => row.time - paid.time <= slow);
    const old = fresh < 0 ? pot : pot.slice(0, fresh);
    if (old.length) { came -= total(old); pot = pot.slice(old.length); }
    out = [...out, row].filter(paid => pot.length && paid.time >= pot[0].time && paid.amount >= came * MAIN);
    const gone = total(out);
    if (!out.length || gone < came * least) continue;
    const whole = gone <= came * 1.05 && row.time - pot.at(-1).time <= drain && distinct(pot, 'from') >= payers;
    if (whole && !isSale(pot, out)) openCase(pot, out, report);
    pot = [];
    out = [];
    came = 0;
  }
}

/** Деньги от двух и больше людей прошли через счёт насквозь: пришли и тут же ушли, возможно, несколько раз подряд. */
function rush(account, free, onward, isSale, minTotal, report) {
  const { payers, pause, share: least } = NOSE.rush, crowd = distinct(account.in, 'from') >= CALM.trade.payers;
  const moves = [...account.in.filter(free), ...account.out.filter(onward)]
    .sort((a, b) => a.time - b.time || (b.to === account.id) - (a.to === account.id));
  for (let start = 0, end; start < moves.length; start = end) {
    end = start + 1;
    while (end < moves.length && moves[end].time - moves[end - 1].time <= pause) end++;
    const visit = moves.slice(start, end), first = visit.findIndex(row => row.to === account.id);
    const last = visit.findLastIndex(row => row.from === account.id);
    const run = visit.slice(Math.max(0, first), last + 1);
    const income = run.filter(row => row.to === account.id);
    const out = run.filter(row => row.from === account.id);
    const came = total(income), gone = total(out);
    if (distinct(income, 'from') < payers || came < minTotal || gone < came * least || !isCovered(run, account.id))
      continue;
    if (!(crowd && isSale(income, out))) openCase(income, out, report);
  }
}

/** Уйти может только то, что уже пришло. Иначе это другие деньги. */
function isCovered(rows, id) {
  let left = 0;
  return rows.every(row => { left += row.to === id ? row.amount : -row.amount; return left >= 0; });
}

/** Залп: несколько человек друг за другом прислали крупные суммы, будто по команде. Деньги могли ещё не уйти. */
function volley(account, free, large, report) {
  const income = account.in.filter(row => row.amount >= large && free(row));
  for (let start = 0, end; start < income.length; start = end) {
    end = start + 1;
    while (end < income.length && income[end].time - income[end - 1].time <= NOSE.volley.pause) end++;
    const batch = income.slice(start, end);
    if (distinct(batch, 'from') >= NOSE.volley.payers) openCase(batch, [], report);
  }
}

/** Платили многие, но деньги остались на счёте. Это ещё не дело, только слабая пометка. */
function quietNotes(account, free, report) {
  const income = account.in.filter(free);
  let noted = 0; // до этого места входящие уже получили пометку
  eachWindow(income, NOSE.collector.period, ['from'], (start, end, payers) => {
    if (payers < NOSE.collector.payers) return;
    for (noted = Math.max(noted, start); noted < end; noted++) {
      report.note(income[noted], 'collector', NOSE.collector.quietWeight,
        `На этот счёт за двое суток прислали деньги ${people(payers)}`);
    }
  });
}

/** Какими переводами собранное ушло дальше. null, если деньги остались на счёте. */
function whereItWent({ out }, last, sum, onward) {
  const large = between(out, last - 1, last + NOSE.collector.drain).filter(row =>
    row.amount >= sum * MAIN && onward(row));
  const gone = fitting(large, sum * 1.05);
  return total(gone) >= sum * NOSE.collector.share ? gone : null;
}

function openCase(batch, out, report) {
  const who = `${people(distinct(batch, 'from'))} за ${took(batch[0].time, batch.at(-1).time)}`;
  const text = out.length
    ? `Деньги прислали ${who}, потом ${share(total(out), total(batch))} ушло дальше`
    : `Крупные суммы на один счёт прислали ${who}`;
  report.open('collector', [...batch, ...out], { hub: batch[0].to });
  for (const row of [...batch, ...out]) report.note(row, 'collector', NOSE.collector.weight, text);
}
