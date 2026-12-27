// Кем был каждый счёт в деле: начало следа, посредник, сборщик. Из ролей accounts.js складывает риск счёта.
import { after, clock, gap, money, people, percent, plural, share, times, took, transfers } from './words.js';
import { distinct, groupBy, total } from './ledger.js';
import { repeated } from './signs/copy.js';

export const ROLES = {
  start: 'начало следа', transit: 'посредник', end: 'конец следа', collector: 'сборщик', payer: 'платил сборщику',
  bait: 'раздаёт наживку', pyramid: 'собирает на пирамиду', pack: 'счёт из стаи', lured: 'возможно, обманут',
  tested: 'карту могли украсть', guide: 'счёт на тропе', doubled: 'платит дважды', double: 'получает дубли',
  desk: 'касса обменника', client: 'клиент обменника', pot: 'общая касса', player: 'платил в общую кассу',
  ring: 'участник кольца', splitter: 'дробит сумму', target: 'получатель', burst: 'ночная серия',
  giver: 'разослал деньги', receiver: 'получатель', card: 'карта в двух городах', spike: 'крупный перевод',
  odd: 'странный перевод', shop: 'магазин', plain: 'обычный счёт',
};

// Эти люди скорее сами пострадали: им звонят, а не подозревают
export const VICTIMS = new Set([
  'start', 'giver', 'payer', 'lured', 'tested', 'doubled', 'spike', 'odd', 'receiver', 'client', 'player',
]);

/** Для каждого вида дела: раздаёт роли через note(счёт, роль, текст, о каких переводах). */
export const BY_KIND = {
  bait({ rows, hub, till = hub, given }, note) {
    const gone = rows.filter(row => row.from === hub && !given.includes(row));
    const back = rows.filter(row => row.to === till), came = money(total(back));
    note(hub, 'bait',
      `Раздал людям небольшие суммы, а они ${till === hub ? 'прислали ему' : 'отправили на другой счёт'} ${came}`);
    if (till !== hub) note(till, 'collector', `Сюда прислали ${came} те, кому перед этим показали лёгкую прибыль`);
    for (const [id, own] of groupBy(back, row => row.from)) {
      // сначала заплатил сам, потом получил прибыль
      const first = given.find(row => row.to === id && row.time >= own[0].time);
      note(id, 'lured', first
        ? `Внёс ${money(own[0].amount)}, получил обратно ${money(first.amount)} и сразу внёс ещё ${money(total(own.slice(1)))}. Возможно, человека обманули`
        : `Получил немного, а потом отправил ${money(total(own))}. Возможно, человека обманули`);
    }
    for (const row of gone)
      if (!back.some(({ from }) => from === row.to)) note(row.to, 'end', gathered(hub, row), [row]);
  },
  pyramid({ rows, hub, next, interest }, note) {
    const income = rows.filter(row => row.to === hub), back = rows.filter(row => row.from === hub);
    note(hub, 'pyramid', interest
      ? `Собрал ${money(total(income))} и платил людям одинаковый процент, а взносы не вернул`
      : `Собрал ${money(total(income))} и платил первым людям деньгами следующих`);
    for (const [id, own] of groupBy(income, row => row.from))
      note(id, 'lured', `Принёс ${money(total(own))} на счёт, похожий на пирамиду. Возможно, человека обманули`);
    for (const { to } of back)
      if (!income.some(({ from }) => from === to))
        note(to, 'receiver', 'Получил деньги со счёта, похожего на пирамиду');
    for (const id of next)
      note(id, 'pyramid',
        `Сюда люди принесли ${money(total(rows.filter(row => row.to === id)))} после выплат из пирамиды`);
  },
  pack({ rows }, note) {
    const senders = distinct(rows, 'from');
    for (const [id, own] of groupBy(rows, row => row.from))
      note(id, 'pack',
        `Вместе с ещё ${plural(senders - 1, 'счётом', 'счетами', 'счетами')} платил общим получателям, сам отправил ${money(total(own))}`);
    for (const [id, own] of groupBy(rows, row => row.to))
      note(id, 'receiver',
        `За ${took(own[0].time, own.at(-1).time)} получил деньги от ${plural(distinct(own, 'from'), 'счёта', 'счетов', 'счетов')}, вместе ${money(total(own))}`);
  },
  path({ rows, walkers, stops }, note) {
    const own = rows.filter(row => walkers.includes(row.from));
    const others = plural(walkers.length - 1, 'человек', 'человека', 'человек');
    for (const [id, sent] of groupBy(own, row => row.from))
      note(id, 'lured',
        `Отправил ${money(total(sent))} по тем же счетам, что и ещё ${others}. Возможно, человека обманули`);
    for (const [id, came] of groupBy(own, row => row.to))
      note(id, 'guide',
        `Сюда по очереди заплатили ${people(distinct(came, 'from'))}, которых вели по одним и тем же счетам: ${money(total(came))}`);
    if (stops) return; // все остальные переводы здесь это то, что людям вернули с тех же счетов
    for (const row of rows) if (!walkers.includes(row.from)) {
      if (walkers.includes(row.to))
        note(row.from, 'guide', 'Отправлял небольшие суммы людям, которых потом вели по одним и тем же счетам', [row]);
      else note(row.to, 'end', gathered(row.from, row), [row]);
    }
  },
  double({ rows }, note) {
    const [{ to }] = rows, sum = money(total(rows));
    for (const [id, own] of groupBy(rows, row => row.from))
      note(id, 'doubled',
        `Уже заплаченные суммы ушли отсюда ещё раз: ${transfers(own.length)}, вместе ${money(total(own))}`);
    note(to, 'double', `Получил ${times(rows.length)} те же суммы, что перед этим ушли другим людям, вместе ${sum}`);
  },
  exchange({ rows, desks, paid, fee }, note) {
    for (const id of desks) {
      const came = rows.filter(row => row.to === id), sent = rows.filter(row => row.from === id);
      note(id, 'desk', [
        came.length && `Принял от людей ${money(total(came))}`,
        sent.length && `${came.length ? 'отправил' : 'Отправил'} другим ${money(total(sent))}`,
      ].filter(Boolean).join(', ') + `. С каждой суммы остаётся ${percent(fee)}`);
    }
    for (const row of rows) {
      const own = paid.includes(row.id);
      note(own ? row.from : row.to, 'client', own
        ? `Отправил ${money(row.amount)} на счёт, похожий на подпольный обменник`
        : `Получил ${money(row.amount)} со счёта, похожего на подпольный обменник`, [row]);
    }
  },
  copy({ rows, way }, note) {
    const paid = repeated(rows, way), others = distinct(paid, 'from') - 1;
    const also = plural(others, 'человек', 'человека', 'человек');
    for (const [id, own] of groupBy(paid, row => row.from)) {
      if (way === 'cards')
        note(id, 'tested',
          `Этой картой заплатили ровно то же, что и картами ещё ${plural(others, 'человека', 'человек', 'человек')}. Возможно, её данные украли`);
      else if (way === 'probe')
        note(id, 'lured',
          `Отправил ${money(own[0].amount)}, а потом ${money(total(own.slice(1)))} на тот же счёт. Так же сделали ещё ${also}. Возможно, доступ к счёту украли`);
      else note(id, 'lured',
        `Отправил ${money(total(own))} тем же получателям и на те же суммы, что и ещё ${also}. Возможно, человека обманули`);
    }
    for (const [id, own] of groupBy(rows.filter(row => !paid.includes(row)), row => row.to)) {
      if (own[0].from === rows[0].to) for (const row of own) note(id, 'end', gathered(row.from, row), [row]);
      else note(id, 'end',
        `Сюда в те же часы отправили ${money(total(own))} ${plural(distinct(own, 'from'), 'человек', 'человека', 'человек')}, у которых перед этим проверили доступ к счёту`,
        own);
    }
    for (const [id, own] of groupBy(paid, row => row.to)) {
      const from = plural(distinct(own, 'from'), 'человека', 'человек', 'человек'), sum = money(total(own));
      if (way === 'cards') note(id, 'receiver', 'Здесь проверяли чужие карты. Владелец мог об этом не знать');
      else if (way === 'probe') note(id, 'end',
        `Получил от ${from} сначала мелочь, а потом крупные суммы, вместе ${sum}`);
      else note(id, 'receiver', `Получил одинаковые платежи от ${from}, вместе ${sum}`);
    }
  },
  chain: noteTrail,
  diamond: noteTrail,
  ring({ rows, hub, fee, till, payer }, note) {
    if (till) return pot(rows, till, payer, note);
    if (hub) {
      note(hub, 'ring', `Отправил деньги, и ${people(rows.length / 2)} вернули их, оставив себе по ${percent(fee)}`);
      for (const row of rows) if (row.to === hub)
        note(row.from, 'ring',
          `Вернул почти всё, что получил, ${money(row.amount)}, и оставил себе ${percent(fee)}, как и остальные`);
    } else for (const row of rows)
      note(row.from, 'ring',
        `Деньги прошли по кругу через этот счёт. Он отправил ${money(row.amount)}`, [row]);
  },
  collector({ rows, hub }, note) {
    const income = rows.filter(row => row.to === hub), out = rows.filter(row => row.from === hub);
    note(hub, 'collector',
      `Собрал ${money(total(income))}: прислали ${people(distinct(income, 'from'))}, ${out.length ? `и ${share(total(out), total(income))} ушло дальше` : 'и всё друг за другом'}`);
    for (const row of income)
      note(row.from, 'payer', `Отправил ${money(row.amount)} на счёт-сборщик. Возможно, человека обманули`, [row]);
    for (const row of out) note(row.to, 'end', gathered(hub, row), [row]);
  },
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
  amount({ rows, pieces, rush }, note) {
    if (rush) {
      note(rows[0].from, 'spike',
        `Отправил ${transfers(rows.length)} подряд на ${money(total(rows))}, и каждый намного больше обычного. Возможно, счёт взломали`);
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

const gathered = (hub, { amount }) => name => `Сюда ушли деньги, которые собрал ${name(hub)}: ${money(amount)}`;

function pot(rows, till, payer, note) {
  const bets = rows.filter(row => row.to === till), back = rows.filter(row => row.from === payer);
  const players = plural(distinct(bets, 'from'), 'человека', 'человек', 'человек');
  note(till, 'pot', `Собрал ${money(total(bets))} у ${players} и передал деньги на ${payer}`);
  note(payer, 'pot', `Раздал ${money(total(back))} людям, которые перед этим платили на ${till}`);
  for (const [id, own] of groupBy(bets, row => row.from)) {
    const won = total(back.filter(row => row.to === id));
    note(id, 'player', `Заплатил в общую кассу ${money(total(own))}${won ? ` и получил обратно ${money(won)}` : ''}`);
  }
}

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
