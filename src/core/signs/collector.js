// Сборщик: много разных людей прислали деньги на один счёт, и большая часть вскоре ушла дальше.
import { money, people, share, took } from '../words.js';
import { between, eachWindow, distinct, fitting, sums, total } from '../ledger.js';
import { NOSE } from '../nose.js';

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
    const small = book.typicalLarge * NOSE.collector.seller.large;
    for (const account of book.accounts.values()) {
      if (account.shop) continue;
      gather(account, NOSE.collector.period, free, onward, small, report);
      gather(account, NOSE.collector.slow, free, onward, small, report);
      if (!account.hub) rush(account, free, onward, book.scaled(NOSE.rush.minTotal), report);
      volley(account, free, book.typicalLarge * NOSE.volley.large, report);
      quietNotes(account, free, report);
    }
  },
};

/**
 * Продавец: покупатели из одного города платят понемногу, а выручку он и в другой день отправлял тому же человеку.
 * Так рассчитываются с поставщиком. Сборщик бросает счёт после первого раза, а суммы у него крупные.
 */
function isSeller({ out }, income, gone, large) {
  const [paid] = gone;
  return gone.length === 1 && distinct(income, 'city') === 1 && income.every(row => row.amount <= large)
    && out.some(row => row.to === paid.to && Math.abs(row.time - paid.time) >= NOSE.collector.seller.again);
}

function gather(account, period, free, onward, small, report) {
  const income = account.in.filter(free), sum = sums(income);
  eachWindow(income, period, ['from'], (start, end, payers) => {
    const out = payers >= NOSE.collector.payers && whereItWent(account, income[end - 1].time, sum(start, end), onward);
    if (!out || isSeller(account, income.slice(start, end), out, small)) return;
    openCase(income.slice(start, end), out, report);
    return end;
  });
}

/** Деньги от двух и больше людей прошли через счёт насквозь: пришли и тут же ушли, возможно, несколько раз подряд. */
function rush(account, free, onward, minTotal, report) {
  const { payers, pause, share: least } = NOSE.rush;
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
    openCase(income, out, report);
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
    row.amount >= sum * 0.2 && onward(row));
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
