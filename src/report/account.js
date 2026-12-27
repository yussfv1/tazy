// Отчёт по одному счёту: всё, что нужно сотруднику перед звонком владельцу. Только тексты и числа, без страницы.
import { explainAccount, idsOf } from '../core/explain.js';
import { total } from '../core/ledger.js';
import { levelOf } from '../core/score.js';
import { money } from '../core/words.js';
import { accountGraph } from '../graph/picture.js';
import { walletsFrom } from '../crypto/match.js';
import { boughtBy } from '../crypto/words.js';
import { MAX_ROWS, aboutFile, describeRow, describeTrace, fact, inShort, roleAndAge } from './content.js';

const NEAR = 2; // на листе А4 места мало, поэтому спокойных соседей показываем по двое, а остальных числом

export function buildAccountReport({ result, id, file, crypto = null, now = new Date() }) {
  const account = result.accounts.get(id), { risk } = account, rows = [...account.in, ...account.out];
  const { who, facts, calm, unknown, questions } = explainAccount(account);
  const about = aboutFile(result, file, crypto, now), wallets = walletsFrom(crypto?.wallets ?? [], account.in);
  const partners = new Set([...account.in.map(row => row.from), ...account.out.map(row => row.to)]);
  const withIds = list => list.map(item => ({ text: item.text, ids: idsOf(item.rows) }));
  return {
    ...about,
    id, score: risk.score, level: levelOf(risk.score), role: roleAndAge(account),
    title: `Счёт ${id}`,
    pdfName: `Отчёт Тазы, счёт ${id}, ${about.date}`,
    facts: [
      { value: money(total(account.in)), name: 'получил' },
      { value: money(total(account.out)), name: 'отправил' },
      fact(rows.length, 'перевод', 'перевода', 'переводов'),
      fact(partners.size, 'связанный счёт', 'связанных счёта', 'связанных счетов'),
    ],
    graph: accountGraph(result, id, { near: NEAR, wallets }),
    traces: describeTrace(wallets, links => ({ bought: boughtBy(links) })),
    who, unknown, questions,
    reasons: withIds(facts), calm: withIds(calm),
    cases: account.cases.map(item => ({ ...inShort(item), link: item.now.text && `Где деньги: ${item.now.text}` })),
    ...ownTransfers(rows),
  };
}

/** Все переводы счёта по порядку. Если их очень много, оставляем самые рискованные. */
function ownTransfers(rows) {
  const shown = [...rows]
    .sort((a, b) => b.risk.score - a.risk.score || b.time - a.time)
    .slice(0, MAX_ROWS)
    .sort((a, b) => a.time - b.time);
  return {
    transfers: shown.map(row => describeRow(row, [])),
    more: rows.length > MAX_ROWS
      ? `Показаны ${MAX_ROWS} самых рискованных из ${rows.length}. Остальные есть в таблице.`
      : null,
  };
}
