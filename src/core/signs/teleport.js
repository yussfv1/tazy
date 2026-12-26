// СВОЙ ПРИЗНАК. Телепорт: один счёт заплатил в двух городах так быстро, что доехать туда нельзя.
// Значит, картой или приложением пользуется кто-то ещё. Дело не в самом городе, а в скорости.
import { HOUR, duration, number } from '../words.js';
import { NOSE } from '../nose.js';

// Координаты городов Казахстана: широта и долгота
const CITIES = {
  'актобе': [50.28, 57.17], 'алматы': [43.24, 76.95], 'астана': [51.16, 71.47], 'шымкент': [42.34, 69.59],
  'караганда': [49.80, 73.11], 'атырау': [47.09, 51.92], 'уральск': [51.23, 51.37], 'актау': [43.65, 51.17],
  'костанай': [53.21, 63.63], 'кокшетау': [53.28, 69.39], 'павлодар': [52.29, 76.97], 'петропавловск': [54.87, 69.16],
  'семей': [50.41, 80.23], 'усть-каменогорск': [49.95, 82.61], 'тараз': [42.90, 71.37], 'кызылорда': [44.85, 65.51],
  'талдыкорган': [45.02, 78.37], 'туркестан': [43.30, 68.27], 'жезказган': [47.80, 67.71], 'экибастуз': [51.72, 75.32],
};

export default {
  finds: [
    { id: 'teleport', name: 'Телепорт', own: true, weight: NOSE.teleport.weight, about: 'Один счёт платит в двух городах, а между операциями времени меньше, чем нужно самолёту.' },
  ],

  find(book, report) {
    const { speed, weight, firstWeight } = NOSE.teleport;
    for (const { out } of book.accounts.values()) {
      for (let i = 1; i < out.length; i++) {
        const before = out[i - 1], after = out[i];
        const km = distance(before.city, after.city), pause = after.time - before.time;
        if (km < 100 || km / (pause / HOUR) < speed) continue;
        report.open('teleport', [before, after], { km });
        report.note(after, 'teleport', weight, `${before.city} → ${after.city}: ${number(km)} км за ${duration(pause)}, так быстро не доехать`);
        report.note(before, 'teleport', firstWeight, `Через ${duration(pause)} с этого же счёта заплатили в городе ${after.city}`);
      }
    }
  },
};

/** Расстояние между городами в километрах. 0, если города нет в списке. */
export function distance(cityA, cityB) {
  const a = CITIES[cityA.toLowerCase()], b = CITIES[cityB.toLowerCase()];
  if (!a || !b) return 0;
  const rad = Math.PI / 180;
  const lat = (b[0] - a[0]) * rad, lon = (b[1] - a[1]) * rad;
  const part = Math.sin(lat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(lon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(part));
}
