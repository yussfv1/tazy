// Сумма сильно выше обычной для этого счёта: одним переводом или по частям, но подряд и одному человеку.
import { DAY, duration, money, times, transfers } from '../words.js';
import { between, distinct, eachWindow, groupBy, total, usualAmount } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'amount', name: 'Скачок суммы', own: false, weight: NOSE.amount.weight,
      about: `Сумма от ${money(NOSE.amount.minAmount)}, в ${NOSE.amount.ratio} и больше раз выше обычной для счёта, а получатель не магазин. `
        + `Или ${NOSE.amount.pieces.count} и больше перевода за ${duration(NOSE.amount.pieces.period)} одному и тому же человеку, вместе тоже крупные. `
        + `Или ${NOSE.amount.rush.count} и больше необычно крупных переводов людям за ${duration(NOSE.amount.rush.period)}.`,
    },
  ],

  find(book, report, alibi) {
    const {
      ratio, noHistory, weight, someRatio, someWeight, shopWeight, inCaseRatio, inCaseWeight, trusted,
    } = NOSE.amount;
    const minAmount = book.scaled(NOSE.amount.minAmount), someMin = book.scaled(NOSE.amount.someMin);
    for (const row of book.rows) {
      if (alibi.has(row.id)) continue;
      const usual = usualAmount(book.get(row.from), row);
      const toShop = book.get(row.to).shop;
      const huge = row.amount >= minAmount
        && (usual ? row.amount >= usual * ratio : row.amount >= book.typicalLarge * noHistory);
      const text = usual
        ? `Сумма в ${times(row.amount / usual)} выше обычной для счёта: ${money(row.amount)} вместо ${money(usual)}`
        : `Крупная сумма ${money(row.amount)}, а обычных переводов у счёта почти не было`;

      if (huge && toShop && !report.isTaken(row)) {
        report.note(row, 'amount', shopWeight, text);
        alibi.set(row.id, {
          kind: 'purchase',
          text: `Похоже на покупку: получателю платят много разных людей в разные дни`,
        });
      } else if (huge) {
        const known = report.isTaken(row), calm = known ? null : excuse(book, row);
        report.note(row, 'amount', known ? inCaseWeight : calm ? trusted.weight : weight, text);
        if (calm) report.note(row, 'excuse', 0, calm);
        else if (!known) openCase(row, book, report, alibi, text);
      } else if (usual && row.amount >= usual * someRatio && row.amount >= someMin && !toShop) {
        report.note(row, 'amount', someWeight, text);
      } else if (report.isTaken(row) && usual && row.amount >= usual * inCaseRatio) {
        report.note(row, 'amount', inCaseWeight, text);
      }
    }
    inPieces(book, report, alibi);
    inRush(book, report, alibi);
  },
};

/** Крупную сумму отправили по частям: каждая часть не так заметна, но все подряд ушли одному и тому же человеку. */
function inPieces(book, report, alibi) {
  const { count, period, large, weight } = NOSE.amount.pieces;
  const least = Math.max(book.typicalLarge * large, book.scaled(NOSE.amount.minAmount));
  const free = row => !alibi.has(row.id) && !report.isTaken(row) && !book.get(row.to).shop && row.from !== row.to;
  for (const account of book.accounts.values()) {
    if (account.out.length < count) continue;
    for (const list of groupBy(account.out.filter(free), row => row.to).values()) {
      eachWindow(list, period, [], (start, end) => {
        const batch = list.slice(start, end), sum = total(batch);
        if (batch.length < count || sum < least || isPayday(account, batch, period, alibi)) return;
        report.open('amount', batch, { pieces: true });
        const text = `${transfers(batch.length)} подряд одному и тому же человеку, вместе ${money(sum)}: `
          + 'похоже на одну сумму по частям';
        for (const row of batch) report.note(row, 'amount', weight, text);
        return end;
      });
    }
  }
}

/** Со счёта подряд уходят крупные для него суммы разным людям: так вор спешит забрать всё, пока его не заметили. */
function inRush(book, report, alibi) {
  const { count, period, ratio, history, weight } = NOSE.amount.rush, minTotal = book.scaled(NOSE.amount.rush.minTotal);
  for (const account of book.accounts.values()) {
    if (account.hub || account.out.length < count + history) continue;
    const free = account.out.filter(row => !alibi.has(row.id) && !report.isTaken(row) && !book.get(row.to).shop);
    eachWindow(free, period, [], (start, end) => {
      if (end - start < count) return;
      const usual = middle(
        account.out.filter(row => row.time < free[start].time || row.time > free[end - 1].time),
        history);
      const batch = free.slice(start, end).filter(row => usual && row.amount >= usual * ratio);
      if (batch.length < count || total(batch) < minTotal || isPayday(account, batch, period, alibi)) return;
      report.open('amount', batch, { rush: true });
      const text = `${transfers(batch.length)} подряд, и каждый хотя бы в ${times(ratio)} больше обычного для счёта, вместе ${money(total(batch))}`;
      for (const row of batch) report.note(row, 'amount', weight, text);
      return end;
    });
  }
}

/** Обычная сумма. null, если переводов меньше, чем нужно, чтобы о ней судить. */
function middle(rows, least) {
  return rows.length < least ? null : rows.map(row => row.amount).sort((a, b) => a - b)[rows.length >> 1];
}

/** В день зарплаты одному человеку могут заплатить несколько раз: оклад, премию, отпускные. */
const isPayday = ({ out }, batch, period, alibi) =>
  between(out, batch[0].time - period, batch.at(-1).time + period).some(row => alibi.get(row.id)?.kind === 'salary');

/**
 * Вслед за крупным переводом на тот же счёт часто уходит ещё: вор или обманутый человек отправляет всё, что
 * есть. А если
 * за час крупно ушло и другим новым людям, это одна серия. В ней не случайна и мелочь, которую отправили для пробы.
 */
function openCase(row, book, report, alibi, text) {
  const { beside, tiny, series, weight } = NOSE.amount, { out } = book.get(row.from);
  const near = between(out, row.time - beside - 1, row.time + beside)
    .filter(other => other !== row && !report.isTaken(other) && !alibi.has(other.id));
  const isNew = to => !out.some(other => other.to === to && Math.abs(other.time - row.time) > beside);
  const rest = near.filter(other => other.to !== row.to && other.amount >= row.amount * series.part
    && Math.abs(other.time - row.time) <= series.period && !book.get(other.to).shop && isNew(other.to));
  const isSeries = isNew(row.to) && rest.length >= series.count;
  const others = near.filter(other => (other.to === row.to
    ? other.amount >= row.amount * tiny || (isSeries && other.time < row.time)
    : isSeries && rest.includes(other)));
  report.open('amount', [row, ...others], isSeries ? { series: true } : {});
  for (const other of others)
    report.note(other, 'amount', weight,
      `Рядом с крупным переводом ${other.to === row.to ? 'на тот же счёт' : 'с этого же счёта'}. ${text}`);
}

/** Крупной сумме нашлось обычное объяснение. Совсем спокойной она не станет, но и тревоги не будет. */
const excuse = (book, row) => (isLandlord(book, row)
  ? 'Но этому получателю крупно платят и другие, и больше половины денег остаётся у него: похоже на аренду'
  : isRevenue(book, row) ? 'Но перед этим счёту понемногу платили разные люди в разные дни: похоже на выручку продавца' : null);

/** Выручка: деньги на этот перевод накопились за несколько дней из небольших оплат от разных людей. */
function isRevenue(book, row) {
  const { payers, days, part } = NOSE.amount.revenue, came = book.get(row.from).in.filter(({ time }) => time < row.time);
  return distinct(came, 'from') >= payers && new Set(came.map(({ time }) => Math.floor(time / DAY))).size >= days
    && total(came) >= row.amount && came.every(({ amount }) => amount <= row.amount * part);
}

/** Хозяин квартиры: крупно платят разные люди, и за следующие сутки больше половины этих денег остаётся у него. */
function isLandlord(book, row) {
  const { payers, large: times, rest, apart } = NOSE.amount.trusted, account = book.get(row.to);
  const large = account.in.filter(row => row.amount >= book.typicalLarge * times);
  if (distinct(large, 'from') < payers) return false;
  // за квартиру не платят все сразу
  if (row.channel === 'atm' || large.some(other => other.from !== row.from && Math.abs(other.time - row.time) < apart))
    return false;
  return large.every(row => {
    const passed = between(account.out, row.time - 1, row.time + rest).filter(next => !book.get(next.to).shop);
    return total(passed) < row.amount * 0.5;
  });
}
