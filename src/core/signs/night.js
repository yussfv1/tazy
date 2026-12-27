// Серии: много переводов разным людям за несколько минут. Ночью это особенно похоже на взломанный счёт.
import { clock, duration, transfers } from '../words.js';
import { eachWindow, hour } from '../ledger.js';
import { NOSE } from '../nose.js';

export const isNight = time => hour(time) >= NOSE.night.from || hour(time) < NOSE.night.to;

export default {
  finds: [
    {
      id: 'night', name: 'Ночная серия', own: false, weight: NOSE.night.weight,
      about: 'Ночью со счёта за полчаса ушло три и больше перевода разным людям. Днём нужна серия плотнее, и вес у неё меньше.',
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row) && !book.get(row.to).shop;
    for (const account of book.accounts.values()) {
      const out = account.out.filter(free);
      nightSeries(out.filter(row => isNight(row.time)), report);
      daySeries(out.filter(row => !isNight(row.time)), report);
      for (const row of account.out) {
        if (isNight(row.time) && !report.isTaken(row)) report.note(row, 'night', NOSE.night.singleWeight, `Перевод ночью, в ${clock(row.time)}`);
      }
    }
  },
};

function nightSeries(rows, report) {
  const { count, period, pause, weight } = NOSE.night;
  eachWindow(rows, period, ['to'], (start, end, receivers) => {
    if (receivers < count) return;
    // Серия длиннее получаса: добираем хвост, пока паузы между переводами короткие
    while (end < rows.length && rows[end].time - rows[end - 1].time <= pause) end++;
    const batch = rows.slice(start, end), time = batch.at(-1).time - batch[0].time;
    report.open('night', batch);
    const text = `Ночью за ${duration(time)} со счёта ушло ${transfers(batch.length)} разным людям`;
    for (const row of batch) report.note(row, 'night', weight, text);
    return end;
  });
}

function daySeries(rows, report) {
  const { count, period, weight } = NOSE.burst;
  let noted = 0; // до этого места переводы уже получили пометку
  eachWindow(rows, period, ['to'], (start, end, receivers) => {
    if (receivers < count) return;
    const text = `За ${duration(rows[end - 1].time - rows[start].time)} со счёта ушло ${transfers(end - start)} разным людям`;
    for (noted = Math.max(noted, start); noted < end; noted++) report.note(rows[noted], 'burst', weight, text);
  });
}
