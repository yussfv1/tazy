// Схемы мошенников для выдуманного города. Задержки, комиссии и число людей каждый раз случайные.
import { DAY, HOUR, MINUTE } from '../core/words.js';
import { CITIES, START, repeat, round } from './places.js';

/** Схемы мошенников. Каждая сама записывает свои переводы в город. */
export const SCHEMES = {
  'цепочка'(town) {
    const { whole, chance, pick } = town.random;
    let from = pick(town.settled), time = town.moment(), amount = whole(town.dare(150, 30), 1500) * 1000;
    const steps = whole(3, 7);
    repeat(steps, i => {
      const to = town.mule();
      const channel = i === steps - 1 && chance(0.7) ? 'atm' : 'mobile';
      const city = chance(0.5) ? from.city : pick(CITIES);
      town.pay(time, from, to, amount, { channel, city, scheme: 'цепочка' });
      from = to;
      time += town.pause();
      amount = round(amount * (1 - town.fee()), 100);
    });
  },
  'кольцо'(town) {
    const { whole, between, pick } = town.random;
    const members = [...town.crowd(whole(3, 5), null)];
    let time = town.moment(), amount = whole(90, 700) * 1000;
    members.forEach((from, i) => {
      town.pay(time, from, members[(i + 1) % members.length], amount, {
        channel: pick(['web', 'mobile']), scheme: 'кольцо',
      });
      time += between(15, town.dare(900, 2400)) * MINUTE;
      amount = round(amount * (1 - between(0, town.dare(0.04, 0.15))), 100);
    });
  },
  'ромб'(town) {
    const { whole, between, pick } = town.random;
    const from = pick(town.settled), middle = town.mule(), end = town.mule(), parts = whole(2, 5);
    const time = town.moment(), amount = whole(300, 1800) * 1000;
    town.pay(time, from, middle, amount, { channel: 'web', scheme: 'ромб' });
    repeat(parts, () => {
      const helper = town.mule();
      const sent = time + between(4, town.dare(40, 400)) * MINUTE;
      const part = round(amount * between(0.9, 0.99) / parts * between(0.93, 1), 100);
      town.pay(sent, middle, helper, part, { city: pick(CITIES), scheme: 'ромб' });
      town.pay(sent + between(5, town.dare(70, 700)) * MINUTE, helper, end, round(part * between(0.9, 0.99), 100), {
        city: pick(CITIES), scheme: 'ромб',
      });
    });
  },
  'сборщик'(town) {
    const { whole, between, pick } = town.random;
    const hub = town.mule(), start = town.moment();
    let sum = 0, last = 0;
    for (const person of town.crowd(whole(town.dare(6, 3), 22), hub)) {
      const amount = round(between(8, 60) * 1000, 500), time = start + between(0, town.dare(40, 72)) * HOUR;
      town.pay(time, person, hub, amount, { scheme: 'сборщик' });
      sum += amount;
      last = Math.max(last, time);
    }
    const time = last + between(0.2, 16) * HOUR, next = town.mule(), amount = round(sum * between(0.72, 0.99), 100);
    town.pay(time, hub, next, amount, { channel: pick(['mobile', 'atm']), scheme: 'сборщик' });
  },
  'наживка'(town) {
    const { whole, between, pick } = town.random;
    const hub = town.mule(), start = town.moment(9, 13);
    let sum = 0, last = 0;
    for (const person of town.crowd(whole(4, 9), hub)) {
      const time = start + between(0, 4) * HOUR, given = round(between(2, 8) * 1000, 500);
      const back = time + between(1, town.dare(20, 34)) * HOUR;
      const amount = round(given * between(town.dare(7, 4), 20), 500);
      town.pay(time, hub, person, given, { scheme: 'наживка' });
      town.pay(back, person, hub, amount, { scheme: 'наживка' });
      sum += amount;
      last = Math.max(last, back);
    }
    town.pay(last + between(0.2, 8) * HOUR, hub, town.mule(), round(sum * between(0.7, 0.98), 100), {
      channel: pick(['mobile', 'atm']), scheme: 'наживка',
    });
  },
  'пирамида'(town) {
    const { whole, between, pick } = town.random;
    const hub = town.mule(), profit = 1 + between(0.1, 0.4);
    let time = START + whole(1, 8) * DAY + between(9, 19) * HOUR, stake = whole(15, 60) * 1000, before = null;
    for (const person of town.crowd(whole(4, 8), hub)) {
      town.pay(time, person, hub, stake, { scheme: 'пирамида' });
      if (before)
        town.pay(time + between(3, town.dare(90, 1500)) * MINUTE, hub, before.person, before.stake * profit, {
          channel: pick(['mobile', 'web']), scheme: 'пирамида',
        });
      before = { person, stake };
      time += between(10, 60) * HOUR;
      stake = round(stake * profit * between(1.01, 1.1), 500);
    }
  },
  'стая'(town) {
    const { whole, between, spread } = town.random;
    const receivers = [...town.crowd(whole(3, 5), null)], start = town.moment(9, 18), base = between(30, 180) * 1000;
    repeat(whole(town.dare(3, 2), 6), () => {
      const from = town.mule();
      for (const to of receivers)
        if (from !== to)
          town.pay(start + between(0, town.dare(120, 400)) * MINUTE, from, to, round(spread(base, 0.25), 100), {
            scheme: 'стая',
          });
    });
  },
  'под копирку'(town) {
    const { whole, between, chance, pick } = town.random, people = [...town.crowd(whole(town.dare(4, 3), 7), null)];
    if (chance(0.5)) { // проверяют украденные карты: сначала мелочь, потом побольше
      const shop = pick(town.shops), small = whole(50, 90) * 10, more = small * whole(3, 12);
      let time = town.moment(0, 23);
      for (const person of people) {
        town.pay(time, person, shop, small, { channel: 'card', scheme: 'под копирку' });
        town.pay(time + between(0.2, town.dare(4, 30)) * MINUTE, person, shop, more, {
          channel: 'card', scheme: 'под копирку',
        });
        time += between(1, town.dare(6, 60)) * MINUTE;
      }
      return;
    }
    const steps = [{ to: town.mule(), amount: round(between(2500, 9000), 100) }];
    repeat(whole(2, 3),
      () =>
        steps.push({ to: town.mule(), amount: round(steps.at(-1).amount * between(town.dare(2.4, 1.7), 4.5), 100) }));
    for (const person of people) { // предоплата, которая всё растёт
      let time = town.moment(9, 20);
      for (const { to, amount } of steps) {
        if (to !== person) town.pay(time, person, to, amount, { scheme: 'под копирку' });
        time += between(0.5, town.dare(12, 60)) * HOUR;
      }
    }
  },
  'дробление'(town) {
    const { whole, between, chance, pick } = town.random;
    const limit = pick([50_000, 100_000, 200_000, 300_000]), from = pick(town.people), one = town.mule();
    const many = town.hard && chance(0.5); // осторожный делит сумму ещё и между людьми
    let time = town.moment(8.5, 14);
    repeat(whole(3, 9), () => {
      const to = many ? town.mule() : one, amount = round(limit * between(town.dare(0.975, 0.94), 0.999), 100);
      town.pay(time, from, to, amount, { scheme: 'дробление' });
      time += between(5, town.dare(90, 600)) * MINUTE;
    });
  },
  'ночная серия'(town) {
    const { whole, between, pick } = town.random;
    const from = pick(town.settled);
    let time = START + whole(1, town.days - 3) * DAY + between(0.2, 4.6) * HOUR;
    for (const to of town.crowd(whole(town.dare(4, 2), 9), from)) {
      town.pay(time, from, to, round(from.usual * between(1.5, 12), 100), { scheme: 'ночная серия' });
      time += between(0.5, town.dare(6, 25)) * MINUTE;
    }
  },
  'телепорт'(town) {
    const { between, pick } = town.random;
    const from = pick(town.settled), time = town.moment();
    const far = pick(CITIES.filter(city =>
      city !== from.city && ![city, from.city].every(name => ['Астана', 'Караганда'].includes(name))));
    town.pay(time, from, pick(town.shops), round(from.usual * between(0.4, 1.2), 10), { channel: 'card' });
    town.pay(time + between(8, town.dare(40, 180)) * MINUTE, from, pick(town.shops), round(from.usual * between(1.2, 4), 10), {
      channel: 'card', city: far, scheme: 'телепорт',
    });
  },
  'скачок'(town) {
    const { between, pick } = town.random;
    const from = pick(town.settled), time = town.moment(), to = town.other(from);
    const amount = Math.max(town.dare(100_000, 60_000), round(from.usual * between(town.dare(10, 5), 45), 500));
    town.pay(time, from, to, amount, { channel: pick(['mobile', 'card', 'web']), scheme: 'скачок' });
  },
};
