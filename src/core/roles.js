// Кем был каждый счёт в деле: начало следа, посредник, сборщик. Из ролей accounts.js складывает риск счёта.
import { after, clock, gap, money, people, share, took, transfers } from './words.js';
import { distinct, groupBy, total } from './ledger.js';
import { CROWD_ROLES } from './roles-crowd.js';

export const ROLES = {
  start: 'начало следа', transit: 'посредник', end: 'конец следа', collector: 'сборщик', payer: 'платил сборщику',
  bait: 'раздаёт наживку', pyramid: 'собирает на пирамиду', pack: 'счёт из стаи', lured: 'возможно, обманут',
  tested: 'карту могли украсть', guide: 'счёт на тропе', doubled: 'платит дважды', double: 'получает дубли',
  swap: 'получает чужие платежи', desk: 'касса обменника', client: 'клиент обменника', pot: 'общая касса',
  player: 'платил в общую кассу',
  ring: 'участник кольца', splitter: 'дробит сумму', target: 'получатель', burst: 'ночная серия',
  giver: 'разослал деньги', receiver: 'получатель', card: 'карта в двух городах', spike: 'крупный перевод',
  odd: 'странный перевод', shop: 'магазин', plain: 'обычный счёт',
};

// Эти люди скорее сами пострадали: им звонят, а не подозревают. card: чужой платит картой, которую у них украли
export const VICTIMS = new Set([
  'start', 'giver', 'payer', 'lured', 'tested', 'doubled', 'spike', 'odd', 'receiver', 'client', 'player', 'card',
]);
/** Был ли человек в этом деле пострадавшим. Простой получатель не в счёт: про него ничего не ясно. */
export const suffered = role => VICTIMS.has(role) && role !== 'receiver';
/** По кому дела связываются в группы. Украденная карта сюда входит: в двух делах ею платит, скорее всего, один вор. */
export const linksCases = role => !VICTIMS.has(role) || role === 'card';

/** Для каждого вида дела: раздаёт роли через note(счёт, роль, текст, о каких переводах). */
export const BY_KIND = {
  ...CROWD_ROLES,
  chain: noteTrail,
  diamond: noteTrail,
  split({ rows }, note) {
    const text = `${transfers(rows.length)} чуть ниже круглой суммы, вместе ${money(total(rows))}`;
    for (const [id, own] of groupBy(rows, row => row.from))
      note(id, 'splitter',
        own.length === rows.length
          ? `Отправил ${text}`
          : `Отправил ${money(total(own))} чуть ниже круглой суммы, а на тот же счёт так же платили и другие`);
    if (distinct(rows, 'to') === 1) note(rows[0].to, 'target', `Получил ${text}`);
    else for (const row of rows) note(row.to, 'receiver',
      `Получил ${money(row.amount)}: это часть суммы, которую разделили`, [row]);
  },
  night({ rows }, note) {
    note(rows[0].from, 'burst',
      `Ночью ушло ${transfers(rows.length)} разным людям на ${money(total(rows))}. Возможно, счёт взломали`);
    for (const row of rows)
      note(row.to, 'receiver', `Получил ${money(row.amount)} во время ночной серии в ${clock(row.time)}`, [row]);
  },
  fan({ rows }, note) {
    note(rows[0].from, 'giver',
      `Отправил ${money(total(rows))} сразу ${people(distinct(rows, 'to'))}. Возможно, человека обманули и торопили`);
    for (const row of rows)
      note(row.to, 'receiver', `Получил ${money(row.amount)}: это часть суммы, которую разослали многим`, [row]);
  },
  teleport({ edge: [first, next] }, note) {
    const cities = `${first.city} и ${next.city}`, pause = took(first.time, next.time);
    note(first.from, 'card',
      `Оплата в городах ${cities} с разницей в ${pause}. Возможно, картой пользуется кто-то ещё`);
  },
  amount({ rows, pieces, rush, series }, note) {
    if (rush || series) {
      note(rows[0].from, 'spike',
        `Отправил ${transfers(rows.length)} подряд на ${money(total(rows))}, `
          + `${rush ? 'и каждый' : 'и это'} намного больше обычного. Возможно, счёт взломали`);
      for (const [id, own] of groupBy(rows, row => row.to))
        note(id, 'receiver', `Получил ${money(total(own))}, когда со счёта подряд уходили крупные суммы`);
      return;
    }
    const sum = money(total(rows)), parts = `${sum} по частям, ${transfers(rows.length)} подряд`;
    note(rows[0].from, 'spike', pieces ? `Отправил ${parts}` : `Отправил необычно крупную для себя сумму: ${sum}`);
    note(rows[0].to, 'receiver', `Получил ${pieces ? parts : `${sum}, а для отправителя это необычно много`}`);
  },
  mixed({ rows: [row] }, note) {
    note(row.from, 'odd', `Отправил ${money(row.amount)}, и в этом переводе сразу несколько странностей`);
    note(row.to, 'receiver', `Получил ${money(row.amount)}, и в этом переводе сразу несколько странностей`);
  },
};

/** Сколько отправил первый счёт следа. Если он сразу разделил сумму, складываем части. */
export const sentFirst = rows => total(rows.filter(row => row.from === rows[0].from));

/** Цепочка и ромб: первый отправил, посредники передали, последний получил. */
function noteTrail({ rows }, note) {
  const start = rows[0].from;
  note(start, 'start',
    `Отсюда начался след: ${money(sentFirst(rows))}. Возможно, владельца обманули, его стоит спросить`);
  for (const id of new Set(rows.map(row => row.to))) {
    const income = rows.filter(row => row.to === id), came = income[0];
    // след мог вернуться туда, откуда вышел
    const out = rows.filter(row => row.from === id && rows.indexOf(row) > rows.indexOf(came));
    if (out.length) {
      const wait = after(gap(came.time, out[0].time));
      note(id, 'transit',
        `Получил ${money(total(income))} и ${wait} отправил дальше ${share(total(out), total(income))}`);
    } else {
      const cash = income.some(row => row.channel === 'atm');
      note(id, 'end', `Сюда пришёл конец следа: ${money(total(income))}${cash ? ' через банкомат' : ''}`);
    }
  }
}
