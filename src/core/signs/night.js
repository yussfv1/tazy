// Серии: много переводов разным людям за несколько минут. Ночью это особенно похоже на взломанный счёт.
import { clock, duration, transfers } from '../words.js';
import { between, distinct, hour } from '../ledger.js';
import { NOSE } from '../nose.js';

export const isNight = time => hour(time) >= NOSE.night.from || hour(time) < NOSE.night.to;

export default {
  finds: [
    { id: 'night', name: 'Ночная серия', own: false, weight: NOSE.night.weight, about: 'Ночью со счёта за полчаса ушло три и больше перевода разным людям. Днём нужна серия плотнее, и вес у неё меньше.' },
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
  for (let i = 0; i < rows.length; i++) {
    const batch = between(rows, rows[i].time - 1, rows[i].time + period);
    if (distinct(batch, 'to') < count || report.isTaken(batch[0])) continue;
    // Серия длиннее получаса: добираем хвост, пока паузы между переводами короткие
    for (let next = i + batch.length; next < rows.length && rows[next].time - batch.at(-1).time <= pause; next++) batch.push(rows[next]);
    report.open('night', batch);
    for (const row of batch) {
      report.note(row, 'night', weight, `Ночью за ${duration(batch.at(-1).time - batch[0].time)} со счёта ушло ${transfers(batch.length)} разным людям`);
    }
  }
}

function daySeries(rows, report) {
  const { count, period, weight } = NOSE.burst;
  const noted = new Set();
  for (let i = 0; i < rows.length; i++) {
    const batch = between(rows, rows[i].time - 1, rows[i].time + period);
    if (distinct(batch, 'to') < count) continue;
    for (const row of batch) {
      if (noted.has(row.id)) continue;
      noted.add(row.id);
      report.note(row, 'burst', weight, `За ${duration(batch.at(-1).time - batch[0].time)} со счёта ушло ${transfers(batch.length)} разным людям`);
    }
  }
}
