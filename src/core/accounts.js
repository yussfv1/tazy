// Риск счёта. Он зависит от роли в деле: тот, кто первым отправил деньги, скорее всего пострадавший,
// а не мошенник. Поэтому у начала следа риск средний и совет «спросить владельца», а не высокий.
import { lowerFirst, money, people, transfers } from './words.js';
import { distinct, total } from './ledger.js';
import { QUIET, ROLE_WEIGHT, VICTIM_LIMIT } from './nose.js';
import { combine, levelOf, mainReason, topReasons } from './score.js';
import { BY_KIND, ROLES, VICTIMS, linksCases, suffered } from './roles.js';

export function scoreAccounts(book, cases) {
  const notes = new Map(), casesOf = new Map();
  for (const item of cases) {
    item.roles = Object.create(null); // кем был счёт именно в этом деле
    item.suspects = new Set(); // по ним дела связываются в группы
    BY_KIND[item.kind]?.(item, (id, role, text, rows) => { // rows: о каких переводах сказано, если не обо всех
      if (!notes.has(id)) notes.set(id, []);
      const say = typeof text === 'function' ? text : () => text; // в тексте есть номер другого счёта
      notes.get(id).push({ role, weight: ROLE_WEIGHT[role], text: say(hub => hub), say, item, rows });
      item.roles[id] ??= ROLES[role];
      if (linksCases(role)) item.suspects.add(id);
    });
    for (const id of item.accounts) casesOf.set(id, [...(casesOf.get(id) ?? []), item]);
  }

  for (const account of book.accounts.values()) {
    const found = weigh(notes.get(account.id) ?? []), strange = strangest(account);
    const reasons = found.length ? topReasons(found) : calmAccount(account, strange);
    const score = found.length ? accountScore(found) : Math.min(QUIET.limit, Math.round(strange.score));
    account.risk = { score, level: levelOf(score), reasons };
    account.notes = found; // всё, что известно про счёт: по одной записи на дело
    account.role = ROLES[found[0]?.role ?? (account.shop ? 'shop' : 'plain')];
    account.victim = found.some(({ role }) => suffered(role)) && found.every(({ role }) => VICTIMS.has(role));
    account.cases = casesOf.get(account.id) ?? [];
  }
}

/**
 * Одну и ту же роль считаем один раз, по делу с самой большой суммой. А если счёт в чём-то подозревают, то дела,
 * где он сам пострадал, оценку не поднимают: от того, что человека обманули, он не подозрительнее. У таких
 * записей вес ноль, поэтому на экране его не видно.
 */
function weigh(notes) {
  const seen = new Set(), suspect = notes.some(({ role }) => !VICTIMS.has(role));
  return [...notes].sort((a, b) => b.weight - a.weight || b.item.amount - a.item.amount)
    .map(note => {
      const idle = seen.has(note.role) || (suspect && suffered(note.role));
      seen.add(note.role);
      return idle ? { ...note, weight: 0 } : note;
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
  for (const [rows, share, own] of [[out, QUIET.out, true], [shop ? [] : income, QUIET.in, false]]) {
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
