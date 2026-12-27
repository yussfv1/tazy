// Риск счёта. Он зависит от роли в деле: тот, кто первым отправил деньги, скорее всего пострадавший,
// а не мошенник. Поэтому у начала следа риск средний и совет «спросить владельца», а не высокий.
import { after, clock, gap, lowerFirst, money, people, percent, plural, share, times, took, transfers } from './words.js';
import { distinct, groupBy, total } from './ledger.js';
import { QUIET, ROLE_WEIGHT, VICTIM_LIMIT } from './nose.js';
import { repeated } from './signs/copy.js';
import { combine, levelOf, mainReason, topReasons } from './score.js';

const ROLES = {
  start: 'начало следа', transit: 'посредник', end: 'конец следа', collector: 'сборщик', payer: 'платил сборщику',
  bait: 'раздаёт наживку', pyramid: 'собирает на пирамиду', pack: 'счёт из стаи', lured: 'возможно, обманут',
  tested: 'карту могли украсть', guide: 'счёт на тропе', doubled: 'платит дважды', double: 'получает дубли',
  ring: 'участник кольца', splitter: 'дробит сумму', target: 'получатель', burst: 'ночная серия',
  receiver: 'получатель', card: 'карта в двух городах', spike: 'крупный перевод', odd: 'странный перевод',
  shop: 'магазин', plain: 'обычный счёт',
};

// Эти люди скорее сами пострадали: им звонят, а не подозревают
const VICTIMS = new Set(['start', 'payer', 'lured', 'tested', 'doubled', 'spike', 'odd', 'receiver']);

export function scoreAccounts(book, cases) {
  const notes = new Map(), casesOf = new Map();
  for (const item of cases) {
    item.roles = Object.create(null); // кем был счёт именно в этом деле
    item.suspects = new Set(); // кто двигал чужие деньги: по ним дела связываются в группы
    BY_KIND[item.kind]?.(item, (id, role, text) => {
      if (!notes.has(id)) notes.set(id, []);
      const say = typeof text === 'function' ? text : () => text; // в тексте есть номер другого счёта
      notes.get(id).push({ role, weight: ROLE_WEIGHT[role], text: say(hub => hub), say, item });
      item.roles[id] ??= ROLES[role];
      if (!VICTIMS.has(role)) item.suspects.add(id);
    });
    for (const id of item.accounts) casesOf.set(id, [...(casesOf.get(id) ?? []), item]);
  }

  for (const account of book.accounts.values()) {
    const found = oncePerRole(notes.get(account.id) ?? []), strange = strangest(account);
    const reasons = found.length ? topReasons(found) : calmAccount(account, strange);
    const score = found.length ? accountScore(found) : Math.min(QUIET.limit, Math.round(strange.score));
    account.risk = { score, level: levelOf(score), reasons };
    account.notes = found; // всё, что известно про счёт: по одной записи на дело
    account.role = ROLES[found[0]?.role ?? (account.shop ? 'shop' : 'plain')];
    account.victim = found.some(item => item.role !== 'receiver') && found.every(item => VICTIMS.has(item.role));
    account.cases = casesOf.get(account.id) ?? [];
  }
}

const BY_KIND = {
  bait({ rows, hub, till = hub, given }, note) {
    const gone = rows.filter(row => row.from === hub && !given.includes(row));
    const back = rows.filter(row => row.to === till), came = money(total(back));
    note(hub, 'bait', `Раздал людям небольшие суммы, а они ${till === hub ? 'прислали ему' : 'отправили на другой счёт'} ${came}`);
    if (till !== hub) note(till, 'collector', `Сюда прислали ${came} те, кому перед этим показали лёгкую прибыль`);
    for (const row of back)
      note(row.from, 'lured', `Получил немного, а потом отправил ${money(row.amount)}. Возможно, человека обманули`);
    for (const row of gone)
      if (!back.some(({ from }) => from === row.to)) note(row.to, 'end', gathered(hub, row));
  },
  pyramid({ rows, hub }, note) {
    const income = rows.filter(row => row.to === hub), back = rows.filter(row => row.from === hub);
    note(hub, 'pyramid', `Собрал ${money(total(income))} и платил первым людям деньгами следующих`);
    for (const [id, own] of groupBy(income, row => row.from))
      note(id, 'lured', `Принёс ${money(total(own))} на счёт, похожий на пирамиду. Возможно, человека обманули`);
    for (const { to } of back)
      if (!income.some(({ from }) => from === to))
        note(to, 'receiver', 'Получил деньги со счёта, похожего на пирамиду');
  },
  pack({ rows }, note) {
    const senders = distinct(rows, 'from');
    for (const [id, own] of groupBy(rows, row => row.from))
      note(id, 'pack',
        `Вместе с ещё ${plural(senders - 1, 'счётом', 'счетами', 'счетами')} платил одним и тем же людям, сам отправил ${money(total(own))}`);
    for (const [id, own] of groupBy(rows, row => row.to))
      note(id, 'receiver',
        `Почти одновременно получил деньги от ${plural(own.length, 'счёта', 'счетов', 'счетов')}, вместе ${money(total(own))}`);
  },
  path({ rows, walkers }, note) {
    const own = rows.filter(row => walkers.includes(row.from)), others = plural(walkers.length - 1, 'человек', 'человека', 'человек');
    for (const [id, sent] of groupBy(own, row => row.from))
      note(id, 'lured', `Отправил ${money(total(sent))} по тем же счетам, что и ещё ${others}. Возможно, человека обманули`);
    for (const [id, came] of groupBy(own, row => row.to))
      note(id, 'guide', `Сюда по очереди заплатили ${people(distinct(came, 'from'))}, которых вели по одним и тем же счетам: ${money(total(came))}`);
    for (const row of rows) if (!walkers.includes(row.from)) {
      if (walkers.includes(row.to)) note(row.from, 'guide', 'Отправлял небольшие суммы людям, которых потом вели по одним и тем же счетам');
      else note(row.to, 'end', gathered(row.from, row));
    }
  },
  double({ rows }, note) {
    const [{ from, to }] = rows, sum = money(total(rows));
    note(from, 'doubled', `Уже заплаченные суммы ушли отсюда ещё раз: ${transfers(rows.length)}, вместе ${sum}`);
    note(to, 'double', `Получил ${times(rows.length)} те же суммы, что перед этим ушли другим людям, вместе ${sum}`);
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
      else note(id, 'lured', `Отправил ${money(total(own))} по тем же шагам, что и ещё ${also}. Возможно, человека обманули`);
    }
    for (const row of rows) if (!paid.includes(row)) note(row.to, 'end', gathered(row.from, row));
    for (const [id, own] of groupBy(paid, row => row.to)) {
      const from = plural(distinct(own, 'from'), 'человека', 'человек', 'человек'), sum = money(total(own));
      if (way === 'cards') note(id, 'receiver', 'Здесь проверяли чужие карты. Владелец мог об этом не знать');
      else if (way === 'probe') note(id, 'end', `Получил от ${from} сначала мелочь, а потом крупные суммы, вместе ${sum}`);
      else note(id, 'receiver', `Получил одинаковые платежи от ${from}, вместе ${sum}`);
    }
  },
  chain: noteTrail,
  diamond: noteTrail,
  ring({ rows, hub, fee }, note) {
    if (hub) {
      note(hub, 'ring', `Отправил деньги, и ${people(rows.length / 2)} вернули их, оставив себе по ${percent(fee)}`);
      for (const row of rows) if (row.to === hub)
        note(row.from, 'ring', `Вернул почти всё, что получил, ${money(row.amount)}, и оставил себе ${percent(fee)}, как и остальные`);
    } else for (const row of rows)
      note(row.from, 'ring', `Через этот счёт деньги прошли по кругу и вернулись: ${money(row.amount)}`);
  },
  collector({ rows, hub }, note) {
    const income = rows.filter(row => row.to === hub), out = rows.filter(row => row.from === hub);
    note(hub, 'collector',
      `Собрал ${money(total(income))}: прислали ${people(distinct(income, 'from'))}, ${out.length ? 'почти всё сразу ушло дальше' : 'и всё друг за другом'}`);
    for (const row of income)
      note(row.from, 'payer', `Отправил ${money(row.amount)} на счёт-сборщик. Возможно, человека обманули`);
    for (const row of out) note(row.to, 'end', gathered(hub, row));
  },
  split({ rows }, note) {
    const text = `${transfers(rows.length)} чуть ниже круглой суммы, вместе ${money(total(rows))}`;
    note(rows[0].from, 'splitter', `Отправил ${text}`);
    if (distinct(rows, 'to') === 1) note(rows[0].to, 'target', `Получил ${text}`);
    else for (const row of rows) note(row.to, 'receiver',
      `Получил ${money(row.amount)}: это часть суммы, которую разделили`);
  },
  night({ rows }, note) {
    note(rows[0].from, 'burst',
      `Ночью ушло ${transfers(rows.length)} разным людям на ${money(total(rows))}. Возможно, счёт взломали`);
    for (const row of rows)
      note(row.to, 'receiver', `Получил ${money(row.amount)} во время ночной серии в ${clock(row.time)}`);
  },
  teleport({ edge: [first, next] }, note) {
    const cities = `${first.city} и ${next.city}`, pause = took(first.time, next.time);
    note(first.from, 'card',
      `Оплата в городах ${cities} с разницей в ${pause}. Возможно, картой пользуется кто-то ещё`);
  },
  amount({ rows, pieces }, note) {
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

/**
 * Одну и ту же роль считаем один раз, по делу с самой большой суммой. У повторов вес ноль, поэтому на экране
 * его не видно.
 */
function oncePerRole(notes) {
  const seen = new Set();
  return [...notes].sort((a, b) => b.weight - a.weight || b.item.amount - a.item.amount)
    .map(note => {
      const again = seen.has(note.role);
      seen.add(note.role);
      return again ? { ...note, weight: 0 } : note;
    });
}

/** Возможного пострадавшего держим на среднем уровне. */
function accountScore(notes) {
  const score = combine(notes);
  return notes.every(item => VICTIMS.has(item.role)) ? Math.min(score, VICTIM_LIMIT) : score;
}

/** Самая странная операция счёта без дел. От неё идёт оценка, но до тревоги она не доходит. */
function strangest({ shop, in: income, out }) {
  let best = { row: null, score: 0, own: true };
  if (shop) return best;
  for (const [rows, share, own] of [[out, QUIET.out, true], [income, QUIET.in, false]]) {
    for (const row of rows) if (row.risk.score * share > best.score) best = { row, score: row.risk.score * share, own };
  }
  return best;
}

function calmAccount(account, { row, own }) {
  const reasons = [];
  if (account.shop) reasons.push(`Похож на магазин: ему платят ${people(distinct(account.in, 'from'))}`);
  else if (account.out.length) {
    const usual = [...account.out].sort((a, b) => a.amount - b.amount)[account.out.length >> 1].amount;
    reasons.push(
      `Отправил ${transfers(account.out.length)}${account.out.length > 1 ? ', обычная сумма около' : ' на'} ${money(usual)}`);
  } else reasons.push(`Только получал деньги: ${transfers(account.in.length)} на ${money(total(account.in))}`);
  if (row) {
    const text = mainReason(row.risk.reasons).text;
    reasons.unshift(`${own ? 'Есть необычная операция' : 'Пришёл необычный перевод'} ${row.id}: ${lowerFirst(text)}`);
    if (row.risk.alibi) reasons.splice(1, 0, row.risk.reasons[0].text);
  }
  else if (!account.shop) reasons.push('Ни в одной подозрительной схеме не участвует');
  return reasons.map(text => ({ role: 'plain', weight: 0, text }));
}
