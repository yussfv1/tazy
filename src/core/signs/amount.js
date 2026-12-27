// Сумма сильно выше обычной для этого счёта.
import { money, times } from '../words.js';
import { usualAmount } from '../ledger.js';
import { NOSE } from '../nose.js';

export default {
  finds: [
    {
      id: 'amount', name: 'Скачок суммы', own: false, weight: NOSE.amount.weight,
      about: `Сумма от ${money(NOSE.amount.minAmount)}, в ${NOSE.amount.ratio} и больше раз выше обычной для счёта, а получатель не магазин.`,
    },
  ],

  find(book, report, alibi) {
    const { ratio, noHistory, weight, someRatio, someWeight, shopWeight, inCaseRatio, inCaseWeight } = NOSE.amount;
    const minAmount = book.scaled(NOSE.amount.minAmount), someMin = book.scaled(NOSE.amount.someMin);
    for (const row of book.rows) {
      if (alibi.has(row.id)) continue;
      const usual = usualAmount(book.get(row.from), row);
      const toShop = book.get(row.to).shop;
      const huge = row.amount >= minAmount && (usual ? row.amount >= usual * ratio : row.amount >= book.typicalLarge * noHistory);
      const text = usual
        ? `Сумма в ${times(row.amount / usual)} выше обычной для счёта: ${money(row.amount)} вместо ${money(usual)}`
        : `Крупная сумма ${money(row.amount)}, а обычных переводов у счёта почти не было`;

      if (huge && toShop && !report.isTaken(row)) {
        report.note(row, 'amount', shopWeight, text);
        alibi.set(row.id, { kind: 'purchase', text: `Похоже на покупку: получателю платят много разных людей в разные дни` });
      } else if (huge) {
        const known = report.isTaken(row);
        report.note(row, 'amount', known ? inCaseWeight : weight, text);
        if (!known) report.open('amount', [row]);
      } else if (usual && row.amount >= usual * someRatio && row.amount >= someMin && !toShop) {
        report.note(row, 'amount', someWeight, text);
      } else if (report.isTaken(row) && usual && row.amount >= usual * inCaseRatio) {
        report.note(row, 'amount', inCaseWeight, text);
      }
    }
  },
};
