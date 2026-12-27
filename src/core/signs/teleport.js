// СВОЙ ПРИЗНАК. Телепорт: один счёт заплатил в двух городах так быстро, что доехать туда нельзя.
// Значит, картой или приложением пользуется кто-то ещё. Дело не в самом городе, а в скорости.
import { HOUR, duration, number } from '../words.js';
import { NOSE } from '../nose.js';

// Города Казахстана: названия на русском, казахском и латиницей, широта и долгота
const CITIES = new Map([
  ['актобе/ақтөбе/aktobe', 50.28, 57.17], ['алматы/almaty', 43.24, 76.95],
  ['астана/нур-султан/astana', 51.16, 71.47], ['шымкент/shymkent', 42.34, 69.59],
  ['караганда/қарағанды/karaganda', 49.80, 73.11], ['атырау/atyrau', 47.09, 51.92],
  ['уральск/орал/uralsk/oral', 51.23, 51.37], ['актау/ақтау/aktau', 43.65, 51.17],
  ['костанай/қостанай/kostanay', 53.21, 63.63], ['кокшетау/көкшетау/kokshetau', 53.28, 69.39],
  ['павлодар/pavlodar', 52.29, 76.97], ['петропавловск/петропавл/petropavl', 54.87, 69.16],
  ['семей/semey', 50.41, 80.23], ['усть-каменогорск/өскемен/oskemen', 49.95, 82.61],
  ['тараз/taraz', 42.90, 71.37], ['кызылорда/қызылорда/kyzylorda', 44.85, 65.51],
  ['талдыкорган/талдықорған/taldykorgan', 45.02, 78.37], ['туркестан/түркістан/turkistan', 43.30, 68.27],
  ['жезказган/жезқазған/zhezkazgan', 47.80, 67.71], ['экибастуз/екібастұз/ekibastuz', 51.72, 75.32],
  ['рудный/rudny', 52.96, 63.13], ['темиртау/теміртау/temirtau', 50.05, 72.96],
  ['балхаш/балқаш/balkhash', 46.85, 74.98], ['жанаозен/жаңаөзен/zhanaozen', 43.34, 52.86],
].flatMap(([names, lat, lon]) => names.split('/').map(name => [name, [lat, lon]])));

const place = city => CITIES.get(city.toLowerCase().replace(/^(г\.|город|қ\.)\s*/, ''));

export default {
  finds: [
    {
      id: 'teleport', name: 'Телепорт', own: true, weight: NOSE.teleport.weight,
      about: 'Один счёт платит в двух городах, а между операциями времени меньше, чем нужно самолёту.',
    },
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
  const a = place(cityA), b = place(cityB);
  if (!a || !b) return 0;
  const rad = Math.PI / 180;
  const lat = (b[0] - a[0]) * rad, lon = (b[1] - a[1]) * rad;
  const part = Math.sin(lat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(lon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(part));
}
