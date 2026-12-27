// Сумма сильно выше обычной для этого счёта.
import { money, times } from '../words.js';
import { between, distinct, total, usualAmount } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'amount', name: 'Скачок суммы', own: false, weight: NOSE.amount.weight,
      about: `Сумма от ${money(NOSE.amount.minAmount)}, в ${NOSE.amount.ratio} и больше раз выше обычной для счёта, а получатель не магазин.`,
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
        const known = report.isTaken(row), calm = !known && isLandlord(book, row);
        report.note(row, 'amount', known ? inCaseWeight : calm ? trusted.weight : weight, text);
        if (calm)
          report.note(row, 'landlord', 0,
            'Но этому получателю крупно платят и другие, и больше половины денег остаётся у него: похоже на аренду');
        else if (!known) openCase(row, book, report, alibi, text);
      } else if (usual && row.amount >= usual * someRatio && row.amount >= someMin && !toShop) {
        report.note(row, 'amount', someWeight, text);
      } else if (report.isTaken(row) && usual && row.amount >= usual * inCaseRatio) {
        report.note(row, 'amount', inCaseWeight, text);
      }
    }
  },
};

/** Вслед за крупным переводом на тот же счёт часто уходит ещё: вор или обманутый человек отправляет всё, что есть. */
function openCase(row, book, report, alibi, text) {
  const { beside, tiny, weight } = NOSE.amount;
  const others = between(book.get(row.from).out, row.time - beside - 1, row.time + beside)
    .filter(other => other !== row && other.to === row.to && other.amount >= row.amount * tiny
      && !report.isTaken(other) && !alibi.has(other.id));
  report.open('amount', [row, ...others]);
  for (const other of others) report.note(other, 'amount', weight, `Рядом с крупным переводом на тот же счёт. ${text}`);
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
