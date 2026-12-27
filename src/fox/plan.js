// «Обмани пса»: схему придумывает человек, а мы прячем её в спокойном выдуманном городе и пускаем туда пса.
// Он не знает ни схемы, ни того, что его проверяют: переводы приходят к нему по одному, как в жизни.
import { analyze } from '../core/analyze.js';
import { SUSPICIOUS } from '../core/score.js';
import { DAY, HOUR, MINUTE } from '../core/words.js';
import { Duty } from '../dog/duty.js';
import { Town } from './town.js';

const NAME = 'ваша схема', BEFORE = 12; // сколько дней город живёт спокойно, прежде чем в нём появятся мошенники

/**
 * Построить город и спрятать в нём схему.
 * plan: sum сколько украсть, parts на сколько частей разделить, middlemen через сколько счетов провести каждую, wait сколько ждать на каждом,
 * fee сколько оставляет себе посредник (0–1), end чем закончить: 'atm' банкомат, 'account' чужой счёт, 'home' обратно хозяину,
 * fresh: счета посредников новые.
 * got: сколько денег дошло, ends: переводы, которыми их забрали.
 */
export function hide({ sum, parts, middlemen, wait, fee, end, fresh }, seed) {
  const town = new Town(seed, { schemes: 0 }), { random } = town, owner = random.pick(town.settled), used = new Set([owner]);
  const mule = () => {
    let found = fresh ? town.account(random.whole(3, 30)) : random.pick(town.settled);
    while (used.has(found)) found = random.pick(town.settled);
    used.add(found);
    return found;
  };
  const pay = (time, from, to, amount, channel = 'mobile') => town.pay(time, from, to, amount, { channel, scheme: NAME });
  const round = amount => Math.floor(amount / 100) * 100, share = round(sum / parts);
  const start = Math.floor(town.rows[0].time / DAY) * DAY + BEFORE * DAY + random.between(10, 13) * HOUR, last = end === 'home' ? owner : mule();

  let got = 0;
  const ends = new Set(); // переводы, которыми мошенник забирает деньги
  for (let part = 0, sent = start; part < parts; part++, sent += random.between(15, 45) * MINUTE) {
    let from = owner, amount = part < parts - 1 ? share : sum - share * (parts - 1), time = sent; // в последней части всё, что осталось
    for (let step = 0; step < middlemen; step++) {
      const to = mule();
      pay(time, from, to, amount);
      from = to;
      amount = round(amount * (1 - fee));
      time += wait * random.between(0.85, 1.15);
    }
    pay(time, from, last, amount, end === 'atm' ? 'atm' : 'mobile');
    ends.add(town.rows.at(-1).id);
    got += amount;
  }
  town.rows.sort((a, b) => a.time - b.time || (a.id < b.id ? -1 : 1));
  return { town, got, ends };
}

/**
 * Пустить пса в этот город. Возвращает { town, got, own: переводы схемы по порядку, bark, rest, late, top }
 * bark: { step, row, score, why } на каком переводе залаял, rest: сколько денег к этой минуте ещё не дошло.
 * late: не успел, но нашёл потом по всей таблице. top: самый подозрительный перевод.
 */
export function chase(plan, seed) {
  const { town, got, ends } = hide(plan, seed), { rows, truth } = town, own = rows.filter(row => truth.has(row.id));
  let done = rows.indexOf(own[0]), bark = null;
  const duty = new Duty(rows.slice(0, done));
  own.forEach((row, step) => {
    if (bark) return;
    const next = rows.indexOf(row) + 1, alarm = duty.add(rows.slice(done, next)).find(({ item }) => item.rows.some(({ id }) => truth.has(id)));
    done = next;
    if (alarm) bark = { step, row, score: alarm.item.score, why: alarm.item.rows.find(({ id }) => id === alarm.row.id).risk.reasons[0].text };
  });
  const rest = bark ? own.slice(bark.step + 1).filter(row => ends.has(row.id)).reduce((sum, row) => sum + row.amount, 0) : 0;
  analyze(rows);
  const [top] = [...own].sort((a, b) => b.risk.score - a.risk.score);
  return { town, got, own, bark, rest, late: !bark && top.risk.score >= SUSPICIOUS, top };
}
