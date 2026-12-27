// СВОЙ ПРИЗНАК. Наживка: счёт раздаёт людям небольшие суммы, а они вскоре присылают ему в разы больше.
// Так работают «инвестиции»: сначала человеку показывают лёгкую прибыль, потом он отдаёт всё, что накопил.
import { money, people, share } from '../words.js';
import { between, distinct, eachWindow, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';
import { goneAfter } from './gone.js';

export default {
  finds: [
    {
      id: 'bait', name: 'Наживка', own: true, weight: NOSE.bait.weight,
      about: `Счёт отправил людям небольшие суммы, и за полтора дня трое или больше вернули ему в ${NOSE.bait.ratio} и больше раза крупнее. `
        + 'Или человеку вернули первый взнос с прибылью, и он тут же внёс намного больше.',
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row);
    for (const account of book.accounts.values()) {
      if (account.shop || account.hub || account.out.length < NOSE.bait.people) continue;
      const bites = findBites(account, free);
      eachWindow(bites, NOSE.bait.period, ['to'], (start, end, caught) => {
        if (caught < NOSE.bait.people) return;
        openCase(account, bites.slice(start, end), free, report);
        return end;
      });
    }
    for (const bites of findTasks(book, free)) openTasks(bites, report);
  },
};

/**
 * «Задания» в мессенджере: взнос платят на один счёт, а прибыль приходит с другого. Увидел прибыль и внёс
 * намного больше.
 * Одна и та же пара счетов у троих человек случайной не бывает.
 */
function findTasks(book, free) {
  const { people: enough, answer, more, profit: [least, most] } = NOSE.bait, tasks = [];
  for (const till of book.accounts.values()) {
    if (till.shop || till.hub) continue;
    for (const [id, paid] of groupBy(till.in.filter(free), row => row.from)) {
      const big = paid.findIndex((row, i) => i > 0 && row.amount >= paid[i - 1].amount * more);
      if (big < 1 || paid[big].time - paid[big - 1].time > answer) continue;
      const stake = paid[big - 1], income = book.get(id).in;
      const profit = between(income, stake.time, paid[big].time).find(row => row.from !== till.id && free(row)
        && row.amount >= stake.amount * least && row.amount <= stake.amount * most);
      if (!profit) continue;
      const first = between(income, stake.time - answer, stake.time).filter(row =>
        row.from === profit.from && free(row));
      tasks.push({ id, hub: profit.from, till: till.id, given: [...first, profit], back: [stake, paid[big]] });
    }
  }
  return [...groupBy(tasks, ({ hub, till }) => `${hub}\n${till}`).values()].filter(list => list.length >= enough);
}

function openTasks(tasks, report) {
  const [{ hub, till }] = tasks, given = tasks.flatMap(task => task.given), back = tasks.flatMap(task => task.back);
  report.open('bait', [...given, ...back], { hub, till, given });
  const text = `${people(tasks.length)} получили свой взнос обратно с прибылью и сразу внесли намного больше, `
    + `вместе ${money(total(back))}`;
  for (const row of [...given, ...back]) report.note(row, 'bait', NOSE.bait.weight, text);
}

/** Пары: сколько дали человеку и сколько он потом вернул. */
function findBites(account, free) {
  const { answer, ratio } = NOSE.bait, used = new Set(), bites = [];
  for (const given of account.out.filter(free)) {
    const back = between(account.in, given.time, given.time + answer)
      .find(row => row.from === given.to && row.amount >= given.amount * ratio && !used.has(row.id) && free(row));
    if (!back) continue;
    used.add(back.id);
    bites.push({ given, back, time: given.time, to: given.to });
  }
  return bites;
}

function openCase(account, caught, free, report) {
  const given = caught.map(bite => bite.given), back = caught.map(bite => bite.back), rows = [...given, ...back];
  const came = [...back].sort((a, b) => a.time - b.time);
  const gone = goneAfter(account, came, row => free(row) && !rows.includes(row));
  report.open('bait', [...rows, ...gone], { hub: account.id, given });
  const text = `Счёт раздал ${money(total(given))}, а ${people(distinct(back, 'from'))} вернули ему ${money(total(back))}`;
  for (const row of rows) report.note(row, 'bait', NOSE.bait.weight, text);
  for (const row of gone)
    report.note(row, 'bait', NOSE.bait.weight, `${text}, и ${share(total(gone), total(back))} ушло дальше`);
}
