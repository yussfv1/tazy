// Веер: один человек за сутки отправил крупные для себя суммы сразу многим, и всем впервые.
// СВОЙ ПРИЗНАК. Его подсказала наша же игра «Обмани пса»: большая сумма, разделённая на десятерых, раньше проходила тихо.
import { distinct, eachWindow, hour, lowerBound, total } from '../ledger.js';
import { CALM, NOSE } from '../nose.js';
import { HOUR, money, people, plural, took } from '../words.js';

const { receivers: MANY, period, minTotal, ratio, history, noHistory, weight } = NOSE.fan;

export default {
  finds: [
    {
      id: 'fan', name: 'Веер', own: true, weight,
      about: `За ${plural(period / HOUR, 'час', 'часа', 'часов')} со счёта ушло от ${money(minTotal)} сразу ${MANY} и больше людям, которым он раньше не платил. `
        + `Каждая сумма в ${ratio} и больше раз выше обычной для этого счёта.`,
    },
  ],

  find(book, report, alibi) {
    for (const account of book.accounts.values()) {
      if (account.out.length < MANY || account.hub) continue;
      const strange = strangeRows(account.out, book).filter(row => !alibi.has(row.id) && !report.isTaken(row) && !book.get(row.to).shop);
      eachWindow(strange, period, ['to'], (start, end, receivers) => {
        const batch = strange.slice(start, end), sum = total(batch);
        if (receivers < MANY || sum < minTotal) return;
        const text = `За ${took(batch[0].time, batch.at(-1).time)} счёт отправил ${money(sum)} сразу ${people(distinct(batch, 'to'))}, и всем впервые`;
        report.open('fan', batch);
        for (const row of batch) report.note(row, 'fan', weight, text);
        return end;
      });
    }
  },
};

/** Получателю раньше не платили, а сумма для счёта большая. Сравниваем с тем, что было больше суток назад: сам веер обычной суммой не станет. */
function strangeRows(out, book) {
  const met = new Set(), old = []; // old: прежние суммы по возрастанию
  let passed = 0;
  return out.filter(row => {
    for (; out[passed].time < row.time - period; passed++) old.splice(lowerBound(old, out[passed].amount, value => value), 0, out[passed].amount);
    if (met.has(row.to)) return false;
    met.add(row.to);
    if (old.length >= history) return row.amount >= old[old.length >> 1] * ratio;
    return row.amount >= book.typicalLarge * noHistory && !likeOffice(row); // своей обычной суммы ещё нет: берём заметную для всего файла
  });
}

/** Давний счёт днём платит с сайта: так делает небольшая фирма, а не человек, которого торопят по телефону. */
function likeOffice({ channel, age, time }) {
  const { age: old, from, to } = CALM.salary;
  return channel === 'web' && age >= old && hour(time) >= from && hour(time) < to;
}
