// Ответы «чего больше»: кто получил больше всех, чем чаще платят, в какие часы опаснее. И связаны ли два
// счёта между собой.
import { total } from '../core/ledger.js';
import { NOSE } from '../core/nose.js';
import { channelName, clock, day, money, number, transfers } from '../core/words.js';
import { byRisk, capital, card, cards, chosen, conditions, groupBy, isNight, pickRows, risky } from './cards.js';

const MOST = 5;
const hourOf = row => new Date(row.time).getUTCHours();
const isSender = text => /(отправ|перев[её]л|перечислил|заплатил|потратил|плат[ия]т)/.test(text)
  && !/(кому|получ)/.test(text);

export const ABOUT_MOST = {
  leaders({ result: { rows, accounts }, asked, text }) {
    const [side, did] = isSender(text.toLowerCase()) ? ['from', 'отправил'] : ['to', 'получил'];
    const words = conditions(asked);
    const list = groupBy(pickRows(rows, asked), row => row[side])
      .map(({ key, rows: own }) => ({ id: key, sum: total(own), count: own.length })).sort((a, b) => b.sum - a.sum),
      [first, ...rest] = list;
    if (!first) return { say: `${capital(words)}: таких переводов нет.`, chips: ['Кто самый опасный?'] };
    const { role } = accounts.get(first.id), next = rest.slice(0, MOST - 1).map(({ id, sum }) => `${id} ${money(sum)}`);
    return {
      say: `${words ? `${capital(words)}: больше` : 'Больше'} всех ${did} счёт ${first.id}, ${role}. `
        + `${capital(transfers(first.count))} на ${money(first.sum)}.`,
      more: [
        next.length > 0 && `Дальше идут ${next.join(', ')}.`,
        'Большая сумма сама по себе не опасна: смотрите на риск.',
      ],
      subject: { type: 'account', id: first.id },
      items: cards('account', list.slice(0, MOST).map(({ id }) => accounts.get(id))),
      chips: ['Можно ли доверять этому счёту?', 'Кто самый опасный?'],
    };
  },

  way(world) {
    const { rows } = world.result, chips = ['Кто снимал наличные?', 'Покажи опасные переводы'];
    if (!rows.some(row => row.channel))
      return { say: 'В этом файле не записано, как отправили деньги.', chips: ['Самый опасный день'] };
    if (world.asked.channel) return chosen(world, chips);
    const ways = list => groupBy(list, row => row.channel);
    const [first, ...rest] = ways(rows);
    const [worst] = ways(rows.filter(risky));
    const named = ({ key, rows: own }) => `${channelName(key)} ${number(own.length)}`;
    return {
      say: `Чаще всего платят так: ${named(first)} из ${number(rows.length)}.`,
      more: [
        rest.length > 0 && `Дальше идут ${rest.map(named).join(', ')}.`,
        worst && `А среди опасных переводов чаще всего: ${named(worst)}.`,
      ],
      items: worst ? cards('row', worst.rows.sort(byRisk)) : [], chips,
    };
  },

  hours({ result: { rows }, asked }) {
    const words = conditions(asked), start = words && `${capital(words)}: `;
    const bad = pickRows(rows, asked).filter(risky);
    const [first] = groupBy(bad, hourOf);
    const hour = value => `${String(value).padStart(2, '0')}:00`;
    if (!first)
      return { say: capital(`${start}опасных переводов нет ни в один час.`), chips: ['Что нашлось в файле?'] };
    return {
      say: `${start}${start ? 'чаще' : 'Чаще'} всего опасные переводы идут с ${hour(first.key)} до ${hour((first.key + 1) % 24)}: `
        + `${number(first.rows.length)} из ${number(bad.length)}.`,
      more: [`Ночью, с ${NOSE.night.from} до ${NOSE.night.to} часов, их ${number(bad.filter(isNight).length)}.`],
      items: cards('row', first.rows.sort(byRisk)), chips: ['Что было ночью?', 'Самый опасный день'],
    };
  },

  banks: () => ({
    say: 'Названий банков в таблице нет, только номера счетов. Поэтому сравнить банки я не могу.',
    more: ['Зато вижу города, дни и то, как отправили деньги.'],
    chips: ['В каком городе больше опасных?', 'Самый опасный день', 'Чем чаще платят?'],
  }),

  /** Спросили про два счёта сразу: платили ли они друг другу или хотя бы встретились в одном деле. */
  pair(world) {
    const answer = link(world), [a, b] = world.asked.accounts.map(id => world.result.accounts.get(id));
    const risks = `Риск у ${a.id} ${a.risk.score} из 100, это ${a.role}. У ${b.id} ${b.risk.score}, это ${b.role}.`;
    return COMPARE.test(world.text.toLowerCase())
      ? { ...answer, say: risks, more: [answer.say, ...(answer.more ?? [])] }
      : { ...answer, more: [...(answer.more ?? []), risks] };
  },
};

/** «Сравни», «чем отличаются», «кто опаснее»: на первом месте оценки, связь после них. */
export const COMPARE = /сравн|отлич|разниц|опасн/;

/** Как связаны два счёта: платили друг другу или встречаются в одном деле. */
function link({ result: { rows, accounts }, asked }) {
  const [a, b] = asked.accounts.map(id => accounts.get(id)), chips = ['Есть связанные дела?', 'Кто самый опасный?'];
  const direct = rows.filter(({ from, to }) => (from === a.id && to === b.id) || (from === b.id && to === a.id));
  const shared = a.cases.filter(item => b.cases.includes(item));
  const items = [...shared.map(item => card('case', item)), ...cards('row', direct)];
  const where = shared.length > 0 && `Оба счёта есть в деле «${shared[0].name}».`;
  if (direct.length) {
    const [first] = direct, sums = direct.length === 1
      ? `${first.from} отправил на ${first.to} ${money(first.amount)}, ${day(first.time)}, ${clock(first.time)}`
      : `между ними ${transfers(direct.length)} на ${money(total(direct))}`;
    return { say: `Да, связаны: ${sums}.`, more: [where], items, chips };
  }
  return {
    say: where
      ? `Друг другу они не платили. Но ${where[0].toLowerCase()}${where.slice(1)}`
      : 'Нет: друг другу они не платили и в одном деле не встречаются.',
    items: items.length ? items : [card('account', a), card('account', b)], chips,
  };
}
