// Серии: много переводов разным людям за несколько минут. Ночью это особенно похоже на взломанный счёт.
import { clock, money, took, transfers } from '../words.js';
import { eachWindow, hour, regularsOf, sums, total } from '../ledger.js';
import { NOSE } from '../nose.js';

export const isNight = time => hour(time) >= NOSE.night.from || hour(time) < NOSE.night.to;

export default {
  finds: [
    {
      id: 'night', name: 'Ночная серия', own: false, weight: NOSE.night.weight,
      about: `Ночью со счёта за час ушло три и больше перевода разным людям, вместе от ${money(NOSE.night.minTotal)}. `
        + 'Если следующие идут с короткими паузами, серия может быть и длиннее часа. '
        + `Днём серия даёт только средний риск, ${NOSE.burst.weight}.`,
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row) && !book.get(row.to).shop;
    for (const account of book.accounts.values()) {
      const out = account.out.filter(free);
      nightSeries(out, report, book.scaled(NOSE.night.minTotal));
      const regulars = regularsOf(account); // днём подряд платят и своим работникам
      daySeries(out.filter(row => !isNight(row.time) && !regulars.has(row.to) && free(row)), report);
      for (const row of account.out) {
        if (!isNight(row.time) || report.isTaken(row) || report.has(row, 'night')) continue;
        report.note(row, 'night', NOSE.night.singleWeight, `Перевод ночью, в ${clock(row.time)}`);
      }
    }
  },
};

function nightSeries(rows, report, minTotal) {
  const { count, period, pause, weight } = NOSE.night;
  // сколько ночных переводов в любом куске списка
  const nights = sums(rows.map(row => ({ amount: Number(isNight(row.time)) })));
  eachWindow(rows, period, ['to'], (start, end, receivers) => {
    // серия могла начаться ночью, а закончиться утром
    if (receivers < count || nights(start, end) * 2 < end - start) return;
    // Серия длиннее часа: добираем хвост, пока паузы короткие и ночь кончилась не больше часа назад
    let dark = rows.slice(start, end).findLast(row => isNight(row.time)).time;
    while (end < rows.length && rows[end].time - rows[end - 1].time <= pause && rows[end].time - dark <= period) {
      if (isNight(rows[end].time)) dark = rows[end].time;
      end++;
    }
    const batch = rows.slice(start, end), large = total(batch) >= minTotal;
    if (large) report.open('night', batch);
    const when = isNight(batch.at(-1).time) ? 'Ночью' : 'Ночью и под утро';
    const text = `${when} за ${took(batch[0].time, batch.at(-1).time)} со счёта ушло ${transfers(batch.length)} разным людям`;
    for (const row of batch) report.note(row, 'night', large ? weight : NOSE.burst.weight, text);
    return end;
  });
}

function daySeries(rows, report) {
  const { count, period, weight } = NOSE.burst;
  let noted = 0; // до этого места переводы уже получили пометку
  eachWindow(rows, period, ['to'], (start, end, receivers) => {
    if (receivers < count) return;
    const text = `За ${took(rows[start].time, rows[end - 1].time)} со счёта ушло ${transfers(end - start)} разным людям`;
    for (noted = Math.max(noted, start); noted < end; noted++) report.note(rows[noted], 'burst', weight, text);
  });
}
