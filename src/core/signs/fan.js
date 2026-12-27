// СВОЙ ПРИЗНАК. Веер: один человек за сутки отправил крупные для себя суммы сразу многим, и всем впервые.
// Его подсказала наша же игра «Обмани пса»: большая сумма, разделённая на десятерых, раньше проходила тихо.
import { distinct, eachWindow, hour, lowerBound, total } from '../ledger.js';
import { CALM, NOSE } from '../nose.js';
import { HOUR, money, number, people, plural, took } from '../words.js';

const { receivers: MANY, period, minTotal, ratio, history, noHistory, crowd, weight } = NOSE.fan;

export default {
  finds: [
    {
      id: 'fan', name: 'Веер', own: true, weight,
      about: `За ${plural(period / HOUR, 'час', 'часа', 'часов')} со счёта ушло от ${money(minTotal)} `
        + `сразу ${MANY} и больше людям, которым он раньше не платил. `
        + `Каждая сумма в ${ratio} и больше раз выше обычной для этого счёта, а если людей от ${crowd.receivers}, `
        + `хватает и ${number(crowd.ratio)} раза.`,
    },
  ],

  find(book, report, alibi) {
    const least = book.scaled(minTotal);
    for (const account of book.accounts.values()) {
      if (account.out.length < MANY || account.hub) continue;
      for (const [many, times] of [[MANY, ratio], [crowd.receivers, crowd.ratio]]) {
        const strange = strangeRows(account.out, book, times)
          .filter(row => !alibi.has(row.id) && !report.isTaken(row) && !book.get(row.to).shop);
        eachWindow(strange, period, ['to'], (start, end, receivers) => {
          const batch = strange.slice(start, end);
          if (receivers < many || total(batch) < least) return;
          open(batch, report);
          return end;
        });
      }
    }
  },
};

function open(batch, report) {
  const text = `За ${took(batch[0].time, batch.at(-1).time)} счёт отправил ${money(total(batch))} `
    + `сразу ${people(distinct(batch, 'to'))}, и всем впервые`;
  report.open('fan', batch);
  for (const row of batch) report.note(row, 'fan', weight, text);
}

/**
 * Получателю раньше не платили, а сумма для счёта большая. Сравниваем с тем, что было больше суток назад: сам веер
 * обычной суммой не станет.
 */
function strangeRows(out, book, times) {
  let large = null; // считаем, только если понадобится
  const met = new Set(), old = []; // old: прежние суммы по возрастанию
  let passed = 0;
  return out.filter(row => {
    for (; out[passed].time < row.time - period; passed++) {
      const { amount } = out[passed];
      old.splice(lowerBound(old, amount, value => value), 0, amount);
    }
    if (met.has(row.to)) return false;
    met.add(row.to);
    if (old.length >= history) return row.amount >= old[old.length >> 1] * times;
    // Своей обычной суммы ещё нет: берём заметную для всего файла
    if ((!old.length && !isSilent(row)) || likeOffice(row)) return false;
    large ??= book.largeWithout(row.from);
    return row.amount >= large * noHistory;
  });
}

/**
 * Счёт раньше ничего не отправлял. Если он давний и вдруг платит с телефона, это странно, а с нового счёта так
 * начинается зарплата у новой фирмы.
 */
const isSilent = ({ channel, age }) => channel === 'mobile' && age >= CALM.salary.age;

/** Давний счёт днём платит с сайта: так делает небольшая фирма, а не человек, которого торопят по телефону. */
function likeOffice({ channel, age, time }) {
  const { age: old, from, to } = CALM.salary;
  return channel === 'web' && age >= old && hour(time) >= from && hour(time) < to;
}
