// Ответы про весь файл: что нового, что опасно, с чего начать. Числа берём из разбора, здесь только слова.
import { moneyIn } from '../core/cases.js';
import { total } from '../core/ledger.js';
import {
  DAY, byCount, dayAndClock, fullPeriod, lowerFirst, money, number, people, percent, plural, transfers, waits,
} from '../core/words.js';
import { HOT, accounts, button, byRisk, capital, card, cards, cases, conditions, pickRows, risky } from './cards.js';

const ALL_RISKY = button('Все опасные', 'danger');

export const ABOUT_FILE = {
  /** «Есть сегодня что проверить?» В старой выписке сегодняшних переводов нет, и об этом надо сказать прямо. */
  today({ result: { rows, cases: found, summary }, now, watching, waiting, can }) {
    const last = Math.floor(summary.to / DAY) * DAY, isToday = last === Math.floor(now / DAY) * DAY;
    const came = rows.filter(row => row.time >= last);
    const bad = came.filter(risky).sort(byRisk);
    const sleeps = !watching && can.watch;
    const start = isToday
      ? `За сегодня ${transfers(came.length)}.`
      : `Сегодня новых переводов нет, последний был ${dayAndClock(summary.to)}.`;
    const check = bad.length
      ? `Проверьте ${plural(bad.length, 'подозрительный', 'подозрительных', 'подозрительных')}${isToday ? '' : ' за тот день'}.`
      : isToday ? 'Подозрительных среди них нет.' : 'Подозрительных в тот день не было.';
    return {
      say: [
        waiting > 0 && `Вашего решения ${waits(waiting)} ${plural(waiting, 'тревога', 'тревоги', 'тревог')}.`, start, check,
      ].filter(Boolean).join(' '),
      more: [
        !bad.length && found.length > 0 && `А всего в файле ${cases(found.length)}. Начните с первого.`,
        sleeps && 'За новыми строками я пока не слежу. Включите, и я залаю сам, как только придёт опасный перевод.',
      ],
      items: bad.length ? cards('row', bad) : cards('case', found, 1),
      subject: bad.length
        ? { type: 'row', id: bad[0].id }
        : found.length
        ? { type: 'case', id: found[0].number }
        : null,
      buttons: [sleeps && button('Следить за новыми', 'watch', { on: true }), ALL_RISKY],
      chips: ['С чего начать?', 'Кто мог пострадать?'],
    };
  },

  summary({ result: { cases: found, groups, summary } }) {
    const what = `${transfers(summary.count)} за ${fullPeriod(summary.from, summary.to)}`,
      left = total(found.map(({ now }) => ({ amount: now.left })));
    if (!found.length)
      return {
        say: `Проверил ${what}. Подозрительных схем не нашёл.`,
        chips: ['Самый крупный перевод', 'Как ты считаешь риск?'],
      };
    return {
      say: `Проверил ${what}. Нашёл ${cases(found.length)}, в них ${risky3(summary.suspicious)}.`,
      more: [
        left > 0 && `Судя по файлу, ${money(left)} ещё лежат на последних счетах. Их можно успеть остановить.`,
        groups.length > 0
          && `Есть дела, которые связаны между собой: ${plural(groups.length, 'группа', 'группы', 'групп')}.`,
      ],
      items: cards('case', found, 3), buttons: [ALL_RISKY, button('Отчёт', 'report')],
      chips: ['С чего начать?', 'Какие схемы нашлись?', 'Кто самый опасный?'],
    };
  },

  danger({ result: { rows, summary }, asked }) {
    const words = conditions(asked);
    const found = pickRows(rows, asked).filter(risky).sort(byRisk);
    const sum = money(moneyIn(found));
    if (!found.length) return {
      say: words ? `${capital(words)}: опасных переводов нет.` : 'Опасных переводов в файле нет.',
      chips: ['Что нашлось в файле?', 'Самый крупный перевод'],
    };
    return {
      say: words
        ? `${capital(words)}: ${risky3(found.length)}, под вопросом ${sum}.`
        : `В файле ${risky3(found.length)}, под вопросом ${sum}. Из них ${madeOf(summary.cases)} ${cases(summary.cases)}.`,
      items: cards('row', found), buttons: [button(`Показать все ${number(summary.suspicious)}`, 'danger')],
      chips: ['С чего начать?', 'Кто самый опасный?', 'Кто мог пострадать?'],
    };
  },

  /** Сначала то дело, где деньги ещё можно остановить: риск никуда не денется, а деньги уйдут. */
  first({ result: { cases: found } }) {
    if (!found.length)
      return { say: 'Подозрительных дел в файле нет, поэтому спешить некуда.', chips: ['Самый крупный перевод'] };
    const [top] = found;
    const rich = found.reduce((best, item) => (item.now.left > best.now.left ? item : best));
    const start = rich.now.left ? rich : top;
    return {
      say: rich.now.left
        ? `Начните с дела «${rich.name}». Там ещё ${money(rich.now.left)}, их можно успеть остановить.`
        : `Начните с дела «${top.name}». Риск ${top.score} из 100, выше нет.`,
      more: [`${start.ask}.`, start !== top && `А самый высокий риск у дела «${top.name}»: ${top.score} из 100.`],
      subject: { type: 'case', id: start.number }, items: cards('case', [...new Set([start, top])]),
      buttons: [button('Пустить пса по следу', 'run', { type: 'case', id: start.number })],
      chips: ['Что с ним делать?', 'О чём спросить владельца?', 'Где сейчас деньги?'],
    };
  },

  victims({ result: { accounts: all } }) {
    const list = [...all.values()].filter(account => account.victim).sort(byRisk);
    if (!list.length)
      return { say: 'Людей, которых могли обмануть, в этом файле не видно.', chips: ['Что нашлось в файле?'] };
    return {
      say: `Могли пострадать ${people(list.length)}: с их счетов деньги ушли в подозрительные схемы. Позвоните им первыми.`,
      more: ['Это не обвинение. Такой человек чаще всего сам не знает, кому заплатил.'],
      items: cards('account', list), chips: ['Что делать, если меня обманули?', 'Кто самый опасный?'],
    };
  },

  top({ result: { accounts: all, cases: found }, text }) {
    if (found.length && /(?<!\p{L})дел[аоу]?(?!\p{L})/u.test(text.toLowerCase())) { // спросили про дела, а не про счета
      const [worst] = found;
      return {
        say: `Самое опасное дело: «${worst.name}», риск ${worst.score} из 100.`,
        more: [worst.story, found.length > 1 && `Всего ${cases(found.length)}, сверху опаснее.`],
        subject: { type: 'case', id: worst.number }, items: cards('case', found),
        chips: ['Почему такой риск?', 'Что с ним делать?', 'Кто самый опасный?'],
      };
    }
    const list = [...all.values()].filter(({ risk }) => risk.score >= HOT).sort((a, b) => b.risk.score - a.risk.score);
    const [first] = list;
    if (!first) return { say: 'Опасных счетов в этом файле нет.', chips: ['Что нашлось в файле?'] };
    return {
      say: `Самый высокий риск у счёта ${first.id}: ${first.risk.score} из 100, ${first.role}.`,
      more: [`${first.risk.reasons[0].text}.`],
      subject: { type: 'account', id: first.id }, items: cards('account', list),
      buttons: [button('Все счета', 'go', { tab: 'accounts' })],
      chips: ['Почему такой риск?', 'О чём спросить владельца?', 'Кто посредники?'],
    };
  },

  groups({ result, subject }) {
    const { groups } = result;
    const item = subject && itemOf(result, subject);
    const own = item && linksOf(item, subject.type, groups);
    if (!groups.length) return {
      say: 'Связанных дел нет: одни и те же посредники в разных делах не встречаются.',
      chips: ['С чего начать?', 'Кто самый опасный?'],
    };
    const [first] = own?.length ? own : groups, many = groups.reduce((sum, group) => sum + group.cases.length, 0);
    if (own?.length) return {
      say: `Да, это группа: ${lowerFirst(first.title)}. В них одни и те же посредники.`,
      more: [first.story, `${first.ask}.`], subject: { type: 'group', id: first.number }, items: cards('group', own),
      chips: ['Кто самый опасный?', 'С чего начать?'],
    };
    return {
      say: `${item ? `${THIS[subject.type]} другие дела не связаны. А всего в файле` : 'Да,'} ${tied(many)} ${cases(many)}. Они сходятся в ${plural(groups.length, 'группу', 'группы', 'групп')}: там одни и те же посредники.`,
      more: [first.story, `${first.ask}.`], subject: { type: 'group', id: first.number },
      items: cards('group', groups), chips: ['Кто самый опасный?', 'С чего начать?'],
    };
  },

  count: ({ result: { summary, rows } }) => ({
    say: `В файле ${transfers(summary.count)} и ${accounts(summary.accounts)}, вместе ${money(summary.amount)}.`,
    more: [
      `Период: ${fullPeriod(summary.from, summary.to)}. Нашлось ${cases(summary.cases)}, в них ${risky3(summary.suspicious)}, это `
        + `${percent(summary.suspicious / summary.count)} от всех.`,
      `Обычный перевод здесь ${money(middle(rows))}: половина меньше, половина больше.`,
    ],
    buttons: [button('Все переводы', 'go', { tab: 'rows' })],
    chips: ['Покажи опасные переводы', 'Самый крупный перевод'],
  }),

  marked({ marked, coins = 0, result }) {
    if (!marked.length && !coins) return {
      say: 'Вы пока ничего не отметили. Откройте дело и нажмите «Отметить для проверки» или скажите мне: отметь это дело.',
      chips: ['С чего начать?'],
    };
    return {
      say: `Для проверки отмечено: ${marked.length + coins}${coins ? `, из них ${plural(coins, 'кошелёк', 'кошелька', 'кошельков')}` : ''}.`,
      items: marked.map(({ type, id }) => card(type, itemOf(result, { type, id }))),
      buttons: [button('Открыть отчёт', 'report', { main: true })],
      chips: ['Напиши письмо начальнику', 'С чего начать?'],
    };
  },
};

const THIS = { case: 'С этим делом', account: 'С этим счётом', row: 'С этим переводом' };
/** Группы, куда входит дело, счёт или перевод, о котором говорим. */
function linksOf(item, type, groups) {
  const mine = type === 'case' ? [item] : item.cases;
  return type === 'group' ? [item] : groups.filter(group => group.cases.some(one => mine.includes(one)));
}

const middle = rows => rows.map(row => row.amount).sort((a, b) => a - b)[rows.length >> 1] ?? 0;
const risky3 = count => plural(count, 'опасный перевод', 'опасных перевода', 'опасных переводов');
const madeOf = count => byCount(count, 'сложилось', 'сложились', 'сложилось');
const tied = count => byCount(count, 'связано', 'связаны', 'связано');

/** Дело, группа, счёт или перевод по типу и номеру. */
export function itemOf({ cases: found, groups, accounts: all, rows }, { type, id }) {
  if (type === 'case') return found.find(item => item.number === id);
  if (type === 'group') return groups.find(item => item.number === id);
  return type === 'row' ? rows.find(row => row.id === id) : all.get(id);
}
