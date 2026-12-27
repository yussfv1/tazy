// СВОЙ ПРИЗНАК. Стая: несколько счетов почти одновременно платят одним и тем же людям.
// Поодиночке такие переводы обычные. Странно, что чужие друг другу счета действуют как один человек.
import { duration, money, plural, took } from '../words.js';
import { between, distinct, groupBy, total } from '../ledger.js';
import { NOSE } from '../nose.js';

const accounts = count => plural(count, 'счёт', 'счёта', 'счетов');

export default {
  finds: [
    {
      id: 'pack', name: 'Стая', own: true, weight: NOSE.pack.weight,
      about: 'Три и больше счёта друг за другом заплатили одним и тем же трём или больше людям. '
        + `Паузы между переводами до ${duration(NOSE.pack.pause)}. Похоже, всеми управляет один человек.`,
    },
  ],

  find(book, report, alibi) {
    const free = row => !alibi.has(row.id) && !report.isTaken(row);
    for (const rows of findPacks(book, free)) {
      if (total(rows) < book.scaled(NOSE.pack.minTotal)) continue;
      if (isSavingsCircle(rows)) {
        const text = 'Похоже на кассу взаимопомощи: люди по очереди скидываются друг другу поровну';
        for (const row of rows) report.note(row, 'circle', 0, text);
        continue;
      }
      report.open('pack', rows);
      const text = `${accounts(distinct(rows, 'from'))} за ${took(rows[0].time, rows.at(-1).time)} `
        + `заплатили одним и тем же людям, вместе ${money(total(rows))}`;
      for (const row of rows) report.note(row, 'pack', NOSE.pack.weight, text);
    }
  },
};

/** Касса взаимопомощи: все вносят одинаково, и почти каждый получатель сам тоже платит. Чужие посредники так не делают. */
function isSavingsCircle(rows) {
  const payers = new Set(rows.map(row => row.from)), receivers = [...new Set(rows.map(row => row.to))];
  return distinct(rows, 'amount') === 1 && receivers.filter(id => payers.has(id)).length > receivers.length / 2;
}

/** Стаю ищем вокруг каждого счёта, начиная с тех, у кого больше всего попутчиков. */
function* findPacks(book, free) {
  const friends = [...findFriends(book, free)].sort(([, a], [, b]) => b.size - a.size);
  for (const [leader, own] of friends) {
    const close = [...own.values()].filter(shared => shared.size >= NOSE.pack.receivers);
    if (close.length + 1 < NOSE.pack.accounts) continue;
    const known = new Set(close.flatMap(shared => [...shared]));
    for (const visit of withoutPauses(book.get(leader).out.filter(row => free(row) && known.has(row.to)))) {
      const from = visit[0].time - NOSE.pack.pause - 1, until = visit.at(-1).time + NOSE.pack.pause;
      const pack = onlyShared([...new Set(visit.map(row => row.to))]
        .flatMap(id => between(book.get(id).in, from, until).filter(free)));
      if (pack.length) yield pack.sort((a, b) => a.time - b.time);
    }
  }
}

/** Кто с кем почти одновременно платил одним и тем же людям: счёт → другой счёт → общие получатели. */
function findFriends(book, free) {
  const friends = new Map();
  const remember = (from, other, to) => {
    if (!friends.has(from)) friends.set(from, new Map());
    const own = friends.get(from);
    if (!own.has(other)) own.set(other, new Set());
    own.get(other).add(to);
  };
  for (const { id, shop, hub, in: all } of book.accounts.values()) {
    if (shop || hub) continue;
    const income = all.filter(free);
    income.forEach((row, i) => {
      for (const other of income.slice(i + 1, i + 1 + NOSE.pack.near)) {
        if (other.time - row.time > NOSE.pack.pause) break;
        if (other.from === row.from) continue;
        remember(row.from, other.from, id);
        remember(other.from, row.from, id);
      }
    });
  }
  return friends;
}

/** Режем список там, где между переводами прошло слишком много времени. */
function withoutPauses(rows) {
  const parts = [];
  for (const row of rows) {
    if (parts.length && row.time - parts.at(-1).at(-1).time <= NOSE.pack.pause) parts.at(-1).push(row);
    else parts.push([row]);
  }
  return parts;
}

/** Оставляем только общих: каждому получателю платили трое и больше, и каждый платил троим и больше из них. */
function onlyShared(rows) {
  const enough = (key, other, least) => {
    const groups = groupBy(rows, row => row[key]);
    return row => distinct(groups.get(row[key]), other) >= least;
  };
  for (let before = Infinity; rows.length < before;) {
    before = rows.length;
    rows = rows.filter(enough('to', 'from', NOSE.pack.accounts));
    rows = rows.filter(enough('from', 'to', NOSE.pack.receivers));
  }
  return rows;
}
