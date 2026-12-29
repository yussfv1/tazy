// Роли в схемах, где сразу много людей: сборщик, пирамида, подмена, обменник и другие. Остальные в roles.js.
import { money, people, percent, plural, share, times, took, transfers } from './words.js';
import { distinct, groupBy, total } from './ledger.js';
import { repeated } from './signs/copy.js';

/** Для каждого вида дела: раздаёт роли через note(счёт, роль, текст, о каких переводах). */
export const CROWD_ROLES = {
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
        ? `Внёс ${money(own[0].amount)}, получил обратно ${money(first.amount)} и сразу внёс ещё ${money(total(own.slice(1)))}. `
          + 'Возможно, человека обманули'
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
        `Платил общим получателям, как и ещё ${plural(senders - 1, 'счёт', 'счёта', 'счетов')}, сам отправил ${money(total(own))}`);
    for (const [id, own] of groupBy(rows, row => row.to))
      note(id, 'receiver',
        `За ${took(own[0].time, own.at(-1).time)} получил деньги от `
          + `${plural(distinct(own, 'from'), 'счёта', 'счетов', 'счетов')}, вместе ${money(total(own))}`);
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
  double({ rows, again }, note) {
    const [{ to }] = again, sum = money(total(again));
    for (const [id, own] of groupBy(again, row => row.from))
      note(id, 'doubled',
        `Уже заплаченные суммы ушли отсюда ещё раз: ${transfers(own.length)}, вместе ${money(total(own))}`, own);
    note(to, 'double', `Получил ${times(again.length)} те же суммы, что перед этим ушли другим людям, вместе ${sum}`);
    for (const row of rows) if (!again.includes(row) && row.to !== again[0].from)
      note(row.to, 'receiver',
        `Заплатил ${money(row.amount)} и получил их обратно. А потом те же деньги ушли ещё раз, уже не ему`);
  },
  swap({ rows, hub }, note) {
    const paid = rows.filter(row => row.to === hub);
    note(hub, 'swap',
      `Сюда стали платить ${people(distinct(paid, 'from'))}, которые раньше отправляли эти же суммы другим. Пришло ${money(total(paid))}`);
    for (const [id, own] of groupBy(paid, row => row.from))
      note(id, 'lured',
        `Раньше платил ${money(own[0].amount)} другому получателю, а теперь `
          + `${own.length > 1 ? `${times(own.length)} отправил` : 'отправил'} столько же сюда. Возможно, ему подменили реквизиты`);
    for (const row of rows) if (row.from === hub) note(row.to, 'end', gathered(hub, row), [row]);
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
    const also = plural(others, 'человек', 'человека', 'человек'), groups = groupBy(paid, row => row.from);
    const stepsOf = own => own.map(row => `${row.to}|${row.amount}`).sort().join();
    const alike = new Set([...groups].map(([, own]) => stepsOf(own))).size === 1;
    for (const [id, own] of groups) {
      if (way === 'cards')
        note(id, 'tested',
          `Этой картой заплатили ровно то же, что и ещё ${also}. Возможно, её данные украли`);
      else if (way === 'probe')
        note(id, 'lured',
          `Отправил ${money(own[0].amount)}, а потом ${money(total(own.slice(1)))} на тот же счёт. `
            + `Так же сделали ещё ${also}. Возможно, доступ к счёту украли`);
      else note(id, 'lured', alike
        ? `Отправил ${money(total(own))} тем же получателям и на те же суммы, что и ещё ${also}. Возможно, человека обманули`
        : `Отправил ${money(total(own))}. Каждый из этих платежей есть и у других людей в этом деле. Возможно, человека обманули`);
    }
    for (const [id, own] of groupBy(rows.filter(row => !paid.includes(row)), row => row.to)) {
      if (own[0].from === rows[0].to) for (const row of own) note(id, 'end', gathered(row.from, row), [row]);
      else note(id, 'end',
        `Сюда в те же часы отправили ${money(total(own))} ${plural(distinct(own, 'from'), 'человек', 'человека', 'человек')}, `
          + 'у которых перед этим проверили доступ к счёту',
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
  ring({ rows, hub, fee, till, payer }, note) {
    if (till) return pot(rows, till, payer, note);
    if (hub) {
      note(hub, 'ring', `Отправил деньги, и ${people(rows.length / 2)} вернули их, оставив себе по ${percent(fee)}`);
      for (const row of rows) if (row.to === hub)
        note(row.from, 'ring',
          `Вернул почти всё, что получил, ${money(row.amount)}, и оставил себе ${percent(fee)}, как и остальные`,
          [row]);
    } else for (const row of rows)
      note(row.from, 'ring',
        `Деньги прошли по кругу через этот счёт. Он отправил ${money(row.amount)}`, [row]);
  },
  collector({ rows, hub }, note) {
    const income = rows.filter(row => row.to === hub), out = rows.filter(row => row.from === hub);
    note(hub, 'collector',
      `Собрал ${money(total(income))}: прислали ${people(distinct(income, 'from'))}, `
        + `${out.length ? `и ${share(total(out), total(income))} ушло дальше` : 'и всё друг за другом'}`);
    for (const row of income)
      note(row.from, 'payer', `Отправил ${money(row.amount)} на счёт-сборщик. Возможно, человека обманули`, [row]);
    for (const row of out) note(row.to, 'end', gathered(hub, row), [row]);
  },
};

const gathered = (hub, { amount }) => name => `Сюда ушли деньги, которые собрал ${name(hub)}: ${money(amount)}`;

function pot(rows, till, payer, note) {
  const bets = rows.filter(row => row.to === till), back = rows.filter(row => row.from === payer);
  const players = plural(distinct(bets, 'from'), 'человека', 'человек', 'человек');
  note(till, 'pot', name => `Собрал ${money(total(bets))} у ${players} и передал деньги на ${name(payer)}`);
  note(payer, 'pot', name => `Раздал ${money(total(back))} людям, которые перед этим платили на ${name(till)}`);
  for (const [id, own] of groupBy(bets, row => row.from)) {
    const won = total(back.filter(row => row.to === id));
    note(id, 'player', `Заплатил в общую кассу ${money(total(own))}${won ? ` и получил обратно ${money(won)}` : ''}`);
  }
}
