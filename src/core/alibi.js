// Алиби: переводы, которые выглядят странно, но у них есть обычное объяснение.
// Без этого шага пёс лаял бы на зарплату, сбор на подарок и крупную покупку.
import { HOUR, DAY, people, transfers } from './words.js';
import { between, distinct, hour, total } from './ledger.js';
import { NOSE } from './nose.js';

export function findAlibis(book) {
  const alibi = new Map();
  for (const account of book.accounts.values()) {
    salary(account, alibi);
    if (!account.shop) gift(account, alibi);
  }
  return alibi;
}

/** Зарплата: давний счёт днём платит сразу многим людям, и деньги на это не пришли только что. */
function salary(account, alibi) {
  const { out } = account;
  for (let i = 0; i < out.length; i++) {
    const batch = between(out, out[i].time - 1, out[i].time + 2 * HOUR);
    if (distinct(batch, 'to') < 8 || !(out[i].age > 180)) continue;
    if (!batch.every(row => hour(row.time) >= 8 && hour(row.time) < 20)) continue;
    const justCame = total(between(account.in, out[i].time - DAY, out[i].time));
    if (justCame > total(batch) * 0.2) continue;
    for (const row of batch) {
      alibi.set(row.id, { kind: 'salary', text: `Похоже на зарплату: ${transfers(batch.length)} разным людям за пару часов, днём, с давнего счёта` });
    }
    i += batch.length - 1;
  }
}

/** Подарок: много людей прислали одинаковые суммы, и деньги остались у получателя. */
function gift(account, alibi) {
  const { payers, period, drain, share } = NOSE.collector;
  const income = account.in.filter(row => !alibi.has(row.id));
  for (let i = 0; i < income.length; i++) {
    const batch = between(income, income[i].time - 1, income[i].time + period);
    if (distinct(batch, 'from') < payers || distinct(batch, 'amount') > 2) continue;
    const last = batch.at(-1).time;
    if (total(between(account.out, last, last + drain)) >= total(batch) * share) continue;
    for (const row of batch) {
      alibi.set(row.id, { kind: 'gift', text: `Похоже на общий сбор: ${people(distinct(batch, 'from'))} прислали одинаковые суммы, деньги остались на счёте` });
    }
  }
}
