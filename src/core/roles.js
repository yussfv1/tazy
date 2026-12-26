// Риск счёта. Он зависит от роли в деле: тот, кто первым отправил деньги, скорее всего пострадавший,
// а не мошенник. Поэтому у начала следа риск средний и совет «спросить владельца», а не высокий.
import { clock, duration, money, people, transfers } from './words.js';
import { distinct, highest, total } from './ledger.js';
import { combine, levelOf, topReasons } from './score.js';

const ROLES = {
  start: 'начало следа', transit: 'посредник', end: 'конец следа', collector: 'сборщик', payer: 'прислал деньги сборщику',
  ring: 'участник кольца', splitter: 'дробит сумму', target: 'получает дробные суммы', burst: 'ночная серия',
  receiver: 'получатель', card: 'карта в двух городах', spike: 'необычно крупный перевод', shop: 'магазин', plain: 'обычный счёт',
};

// Эти люди скорее сами пострадали: им звонят, а не подозревают
const VICTIMS = new Set(['start', 'payer', 'spike', 'receiver']);
const MEDIUM_TOP = 69;

export function scoreAccounts(book, cases) {
  const notes = new Map(), casesOf = new Map();
  for (const item of cases) {
    item.roles = {}; // кем был счёт именно в этом деле
    item.suspects = new Set(); // кто двигал чужие деньги: по ним дела связываются в группы
    BY_KIND[item.kind]?.(item, (id, role, weight, text) => {
      if (!notes.has(id)) notes.set(id, []);
      notes.get(id).push({ role, weight, text, item });
      item.roles[id] ??= ROLES[role];
      if (!VICTIMS.has(role)) item.suspects.add(id);
    });
    for (const id of item.accounts) casesOf.set(id, [...(casesOf.get(id) ?? []), item]);
  }

  for (const account of book.accounts.values()) {
    const found = topReasons(notes.get(account.id) ?? []);
    const reasons = found.length ? found : calmAccount(account);
    const score = found.length ? accountScore(found) : quietScore(account);
    account.risk = { score, level: levelOf(score), reasons };
    account.role = ROLES[found[0]?.role ?? (account.shop ? 'shop' : 'plain')];
    account.victim = found.length > 0 && found.every(item => VICTIMS.has(item.role));
    account.cases = casesOf.get(account.id) ?? [];
  }
}

const BY_KIND = {
  chain: noteTrail,
  diamond: noteTrail,
  ring({ rows }, note) {
    for (const row of rows) note(row.from, 'ring', 80, `Через этот счёт деньги прошли по кругу и вернулись: ${money(row.amount)}`);
  },
  collector({ rows }, note) {
    const hub = commonAccount(rows), income = rows.filter(row => row.to === hub), out = rows.filter(row => row.from === hub);
    note(hub, 'collector', 85, `Собрал ${money(total(income))}: прислали ${people(distinct(income, 'from'))}, почти всё сразу ушло дальше`);
    for (const row of income) note(row.from, 'payer', 45, `Отправил ${money(row.amount)} на счёт-сборщик. Возможно, человека обманули`);
    for (const row of out) note(row.to, 'end', 72, `Сюда ушло всё, что собрал ${hub}: ${money(row.amount)}`);
  },
  split({ rows }, note) {
    const text = `${transfers(rows.length)} чуть ниже круглой суммы, вместе ${money(total(rows))}`;
    note(rows[0].from, 'splitter', 78, `Отправил ${text}`);
    note(rows[0].to, 'target', 78, `Получил ${text}`);
  },
  night({ rows }, note) {
    note(rows[0].from, 'burst', 74, `Ночью ушло ${transfers(rows.length)} разным людям на ${money(total(rows))}. Возможно, счёт взломали`);
    for (const row of rows) note(row.to, 'receiver', 40, `Получил ${money(row.amount)} во время ночной серии в ${clock(row.time)}`);
  },
  teleport({ rows }, note) {
    note(rows[0].from, 'card', 70, `Оплата в городах ${rows[0].city} и ${rows[1].city} с разницей в ${duration(rows[1].time - rows[0].time)}. Возможно, картой пользуется кто-то ещё`);
  },
  amount({ rows: [row] }, note) {
    note(row.from, 'spike', 55, `Отправил необычно крупную для себя сумму: ${money(row.amount)}`);
    note(row.to, 'receiver', 45, `Получил ${money(row.amount)}, а для отправителя это необычно много`);
  },
};

/** Цепочка и ромб: первый отправил, посредники передали, последний получил. */
function noteTrail({ rows }, note) {
  const start = rows[0].from;
  note(start, 'start', 55, `Отсюда начался след: ${money(rows[0].amount)}. Возможно, владельца обманули, его стоит спросить`);
  for (const id of new Set(rows.map(row => row.to))) {
    const income = rows.filter(row => row.to === id), out = rows.filter(row => row.from === id);
    if (out.length) {
      const wait = duration(out[0].time - income[0].time), percent = Math.round(total(out) / total(income) * 100);
      note(id, 'transit', 85, `Получил ${money(total(income))} и через ${wait} отправил дальше ${percent}%`);
    } else {
      const cash = income.some(row => row.channel === 'atm');
      note(id, 'end', 75, `Сюда пришёл конец следа: ${money(total(income))}${cash ? ', деньги сняли через банкомат' : ''}`);
    }
  }
}

/** Одну и ту же роль считаем один раз, а возможного пострадавшего держим на среднем уровне. */
function accountScore(notes) {
  const seen = new Set();
  const score = combine(notes.filter(item => !seen.has(item.role) && seen.add(item.role)));
  return notes.every(item => VICTIMS.has(item.role)) ? Math.min(score, MEDIUM_TOP) : score;
}

function commonAccount(rows) {
  const count = new Map();
  for (const row of rows) for (const id of [row.from, row.to]) count.set(id, (count.get(id) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0][0];
}

/** У счёта без дел оценка идёт от его самых странных операций, но остаётся ниже тревоги. */
function quietScore(account) {
  if (account.shop) return 0;
  const worst = Math.max(highest(account.out, row => row.risk.score), highest(account.in, row => row.risk.score * 0.6));
  return Math.min(39, Math.round(worst * 0.8));
}

function calmAccount(account) {
  const reasons = [];
  if (account.shop) reasons.push(`Похож на магазин: ему платят ${people(distinct(account.in, 'from'))}`);
  else if (account.out.length) {
    const usual = [...account.out].sort((a, b) => a.amount - b.amount)[account.out.length >> 1].amount;
    reasons.push(`Отправил ${transfers(account.out.length)}, обычная сумма около ${money(usual)}`);
  } else reasons.push(`Только получал деньги: ${transfers(account.in.length)} на ${money(total(account.in))}`);
  const strange = [...account.out].sort((a, b) => b.risk.score - a.risk.score)[0];
  if (strange?.risk.score >= 20) reasons.unshift(`Есть необычная операция: ${strange.risk.reasons[0].text}`);
  else if (!account.shop) reasons.push('Ни в одной подозрительной схеме не участвует');
  return reasons.map(text => ({ role: 'plain', weight: 0, text }));
}
