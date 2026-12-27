// СВОЙ ПРИЗНАК. Телепорт: картой одного счёта заплатили в двух городах так быстро, что доехать туда нельзя.
// Значит, картой пользуется кто-то ещё. Дело не в самом городе, а в том, что на дорогу не было времени.
import { DAY, HOUR, money, number, plural, took } from '../words.js';
import { groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';

// Только здесь человек сам стоит с картой в этом городе. Про сайт, телефон и незнакомый канал такого не скажешь
const IN_PERSON = new Set(['card', 'atm']);

// Города: названия на русском, казахском и латиницей, широта и долгота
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
  ['москва/мәскеу/moscow', 55.76, 37.62], ['санкт-петербург/saint petersburg', 59.94, 30.31],
  ['новосибирск/novosibirsk', 55.03, 82.92], ['омск/omsk', 54.99, 73.37],
  ['ташкент/toshkent/tashkent', 41.30, 69.24], ['бишкек/bishkek', 42.87, 74.59],
  ['стамбул/istanbul', 41.01, 28.98], ['анталья/antalya', 36.90, 30.70],
  ['дубай/dubai', 25.20, 55.27], ['пекин/beijing', 39.90, 116.41],
].flatMap(([names, lat, lon]) => names.split('/').map(name => [name, [lat, lon]])));

const place = city => CITIES.get(city.toLowerCase().replace(/^(г\.|город|қ\.)\s*/, ''));

export default {
  finds: [
    {
      id: 'teleport', name: 'Телепорт', own: true, weight: NOSE.teleport.weight,
      about: 'Картой одного счёта платят в двух городах, а времени между ними не хватит даже на самолёт. '
        + 'Без других странностей риск средний.',
    },
  ],

  find(book, report) {
    const { weight, firstWeight, seriesWeight } = NOSE.teleport, seriesTotal = book.scaled(NOSE.teleport.seriesTotal);
    for (const account of book.accounts.values()) {
      const visits = account.out.filter(row => IN_PERSON.has(row.channel) && place(row.city));
      for (const { home, away, edge: [before, after] } of findJumps(visits, account.out)) {
        report.open('teleport', [home, ...away], {
          km: distance(before.city, after.city), edge: [before, after], away,
        });
        const gap = took(before.time, after.time), other = away[0].city;
        report.note(home, 'teleport', firstWeight, home === before
          ? `Через ${gap} с этого же счёта заплатили в городе ${other}`
          : `За ${gap} до этого с этого же счёта платили в городе ${other}`);
        for (const row of away) {
          const [from, to] = row.time < home.time ? [row, home] : [home, row];
          const road = `${from.city} → ${to.city}: ${number(distance(from.city, to.city))} км за ${took(from.time, to.time)}`;
          report.note(row, 'teleport', weight, `${road}, так быстро не доехать`);
          if (away.length > 1 && total(away) >= seriesTotal)
            report.note(row, 'series', seriesWeight,
              `Не в своём городе прошло ${operations(away.length)} подряд на ${money(total(away))}`);
        }
      }
    }
  },
};

const operations = count => plural(count, 'операция', 'операции', 'операций');

/** Человек не мог успеть из одного города в другой даже самолётом. */
function tooFast(from, to) {
  const { flight, airport } = NOSE.teleport, km = distance(from.city, to.city);
  return km >= 100 && to.time - from.time < airport + km / flight * HOUR;
}

/** Город, где этим счётом платят в другие дни. null, если это непонятно. */
function usualCity(rows, from, until) {
  const others = rows.filter(row => row.time < from - DAY || row.time > until + DAY);
  const cities = [...groupBy(others, row => row.city).values()].sort((a, b) => b.length - a.length);
  return cities.length && cities[0].length > (cities[1]?.length ?? 0) ? cities[0][0].city : null;
}

/**
 * home: оплата, в которой не сомневаемся, away: всё, что прошло там, куда хозяин не мог успеть. Если вор заплатил
 * в чужом городе три раза, это один прыжок, а не один перевод. edge: две соседние оплаты, между которыми прыжок.
 */
function findJumps(visits, all) {
  const jumps = [];
  let home = visits[0], away = [];
  for (const row of [...visits.slice(1), null]) {
    if (row && tooFast(home, row)) { away.push(row); continue; }
    if (away.length) jumps.push(turn({ home, away, edge: [home, away[0]] }, visits, all));
    home = row;
    away = [];
  }
  return jumps;
}

/** Если прыжок закончился в своём городе, значит, чужими были оплаты до него, а не после. */
function turn(jump, visits, all) {
  const [first] = jump.away, usual = usualCity(all, jump.home.time, jump.away.at(-1).time);
  if (jump.home.city === usual || first.city !== usual) return jump;
  const strange = visits.filter(row => row !== first && row.city !== usual
    && (row.time <= first.time ? tooFast(row, first) : tooFast(first, row)));
  return { home: first, away: strange, edge: [jump.home, first] };
}

/** Расстояние между городами в километрах. 0, если города нет в списке. */
export function distance(cityA, cityB) {
  const a = place(cityA), b = place(cityB);
  if (!a || !b) return 0;
  const rad = Math.PI / 180;
  const lat = (b[0] - a[0]) * rad, lon = (b[1] - a[1]) * rad;
  const part = Math.sin(lat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(lon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(part));
}
