// Выдуманный город: люди, магазины, обычные переводы, ловушки (зарплата, подарок, покупка) и схемы мошенников.
// Нужен, чтобы честно проверять пса на данных, которых он раньше не видел. Настоящий файл здесь не используется.
import { MINUTE, HOUR, DAY } from '../core/words.js';

const CITIES = ['Актобе', 'Алматы', 'Астана', 'Шымкент', 'Караганда', 'Атырау', 'Уральск'];
const START = Date.UTC(2025, 2, 1);

/** Одинаковое зерно всегда даёт одинаковый город. */
export function randomFrom(seed) {
  let state = seed | 0;
  const next = () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  return {
    next,
    chance: share => next() < share,
    between: (a, b) => a + (b - a) * next(),
    whole: (a, b) => Math.floor(a + (b - a + 1) * next()),
    pick: list => list[Math.floor(next() * list.length)],
    spread: (middle, width) => middle * Math.exp(width * normal()),
  };
}

export class Town {
  rows = [];
  truth = new Map(); // номер операции → вид схемы. Только подозрительные.
  traps = new Map(); // номер операции → вид ловушки. Похоже на мошенников, но это обычная жизнь.

  /**
   * hard: мошенники осторожные. Они знают, на что лает пёс, и держатся подальше от его границ:
   * деньги лежат до двух суток, комиссия доходит до 28%, части уходят разным людям, а между переводами большие паузы.
   */
  constructor(seed, { days = 30, schemes = 8, traps = true, hard = false } = {}) {
    this.random = randomFrom(seed);
    this.hard = hard;
    this.days = days;
    this.lastId = 0;
    this.lastAccount = 0;
    this.settle();
    this.live();
    if (traps) this.addTraps();
    for (let i = 0; i < schemes; i++) this.random.pick(Object.values(SCHEMES))(this);
    this.rows.sort((a, b) => a.time - b.time || (a.id < b.id ? -1 : 1));
  }

  account(age) {
    const { pick, spread } = this.random;
    return { id: `Z${String(++this.lastAccount).padStart(4, '0')}`, age, city: pick(CITIES), usual: spread(9000, 0.5) };
  }

  /** Записать перевод. kind указываем только для схем и ловушек. */
  pay(time, from, to, amount, { channel = 'mobile', city = from.city, scheme, trap } = {}) {
    const id = `S${String(++this.lastId).padStart(6, '0')}`;
    const age = Math.max(1, Math.round(from.age + (time - START) / DAY));
    this.rows.push({
      id, from: from.id, to: to.id, channel, city, age,
      time: Math.round(time / 1000) * 1000, amount: Math.max(500, Math.round(amount)),
    });
    if (scheme) this.truth.set(id, scheme);
    if (trap) this.traps.set(id, trap);
  }

  settle() {
    const { whole, chance, spread, pick } = this.random;
    const age = () => (chance(0.06) ? whole(3, 40) : Math.round(spread(700, 0.8)) + 40);
    this.people = Array.from({ length: whole(120, 260) }, () => this.account(age()));
    this.shops = Array.from({ length: whole(8, 22) }, () => this.account(1000));
    for (const person of this.people) {
      person.friends = Array.from({ length: whole(1, 5) }, () => pick(this.people)).filter(friend => friend !== person);
      person.shops = Array.from({ length: whole(2, 6) }, () => pick(this.shops));
    }
    this.settled = this.people.filter(person => person.age > 60);
  }

  /** Обычная жизнь: покупки и переводы знакомым. */
  live() {
    const { whole, between, chance, pick, spread } = this.random;
    for (const person of this.people) {
      const count = Math.max(1, Math.round(spread(4.5, 0.6) * between(0.5, 1.6)));
      const times = Array.from({ length: count }, () => START + whole(0, this.days - 1) * DAY + this.hour() * HOUR);
      times.sort((a, b) => a - b);
      let city = person.city, before = -Infinity;
      for (const time of times) {
        if (time - before > 12 * HOUR) city = chance(0.02) ? pick(CITIES) : person.city;
        before = time;
        if (chance(0.42)) this.buy(time, person, city); else this.send(time, person, city);
      }
    }
  }

  buy(time, person, city) {
    const { pick, spread } = this.random, shop = pick(person.shops), amount = round(spread(person.usual, 0.7), 10);
    this.pay(time, person, shop, amount, { channel: pick(['card', 'card', 'mobile', 'web']), city });
  }

  send(time, person, city) {
    const { chance, pick, spread } = this.random;
    const friend = person.friends.length && chance(0.8) ? pick(person.friends) : this.other(person);
    const amount = round(spread(person.usual, 0.8), chance(0.8) ? 500 : 100);
    this.pay(time, person, friend, amount, { channel: pick(['mobile', 'mobile', 'card', 'web', 'atm']), city });
  }

  addTraps() {
    const { whole, between, pick } = this.random;
    repeat(whole(1, 3), () => { // зарплата
      const company = this.account(whole(400, 3000)), time = this.moment(9, 16), base = between(90, 300) * 1000;
      repeat(whole(9, 40), () => {
        const moment = time + between(0, 90) * MINUTE, worker = pick(this.people), amount = round(base * between(0.8, 1.9), 500);
        this.pay(moment, company, worker, amount, { channel: 'web', trap: 'зарплата' });
      });
    });
    repeat(whole(0, 2), () => { // сбор на подарок
      const hero = pick(this.settled), time = this.moment(), sum = pick([1000, 2000, 3000, 5000, 10000]);
      for (const guest of this.crowd(whole(6, 18), hero)) this.pay(time + between(0, 30) * HOUR, guest, hero, sum, { trap: 'подарок' });
    });
    repeat(whole(1, 5), () => { // крупная покупка
      const moment = this.moment(), person = pick(this.settled), shop = pick(this.shops), amount = between(300, 5000) * 1000;
      this.pay(moment, person, shop, amount, { channel: pick(['card', 'web']), trap: 'покупка' });
    });
    repeat(whole(0, 3), () => { // вернул долг другу
      const person = pick(this.settled);
      this.pay(this.moment(), person, this.other(person), round(person.usual * between(3, 7), 500), { trap: 'долг' });
    });
  }

  hour() {
    const { next, between } = this.random, dice = next();
    return dice < 0.05 ? between(0, 6) : dice < 0.12 ? between(6, 9) : dice < 0.95 ? between(9, 21.5) : between(21.5, 24);
  }

  /** Сколько деньги лежат на счёте посредника и сколько он оставляет себе. */
  pause() { return (this.hard ? 4 * 700 ** this.random.next() : this.random.between(4, 90)) * MINUTE; }
  fee() { return this.random.between(0.005, this.hard ? 0.28 : 0.12); }
  moment(from = 8.5, to = 21) { return START + this.random.whole(1, this.days - 3) * DAY + this.random.between(from, to) * HOUR; }
  other(person) { let found = person; while (found === person) found = this.random.pick(this.people); return found; }
  /** Обычный мошенник держится первого числа, а осторожный второго. */
  dare(bold, careful) { return this.hard ? careful : bold; }
  mule() { return this.random.chance(0.75) ? this.account(this.random.whole(2, 45)) : this.random.pick(this.people); }
  crowd(size, except) { const found = new Set(); while (found.size < size) { const person = this.other(except); found.add(person); } return found; }
}

const round = (amount, step) => Math.max(500, Math.round(amount / step) * step);
const repeat = (count, action) => { for (let i = 0; i < count; i++) action(i); };

/** Схемы мошенников. Каждая сама записывает свои переводы в город. */
export const SCHEMES = {
  'цепочка'(town) {
    const { whole, chance, pick } = town.random;
    let from = pick(town.settled), time = town.moment(), amount = whole(town.dare(150, 30), 1500) * 1000;
    const steps = whole(3, 7);
    repeat(steps, i => {
      const to = town.mule(), channel = i === steps - 1 && chance(0.7) ? 'atm' : 'mobile', city = chance(0.5) ? from.city : pick(CITIES);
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
      town.pay(time, from, members[(i + 1) % members.length], amount, { channel: pick(['web', 'mobile']), scheme: 'кольцо' });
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
      const helper = town.mule(), sent = time + between(4, town.dare(40, 400)) * MINUTE, part = round(amount * between(0.9, 0.99) / parts * between(0.93, 1), 100);
      town.pay(sent, middle, helper, part, { city: pick(CITIES), scheme: 'ромб' });
      town.pay(sent + between(5, town.dare(70, 700)) * MINUTE, helper, end, round(part * between(0.9, 0.99), 100), { city: pick(CITIES), scheme: 'ромб' });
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
      const back = time + between(1, town.dare(20, 34)) * HOUR, amount = round(given * between(town.dare(7, 4), 20), 500);
      town.pay(time, hub, person, given, { scheme: 'наживка' });
      town.pay(back, person, hub, amount, { scheme: 'наживка' });
      sum += amount;
      last = Math.max(last, back);
    }
    town.pay(last + between(0.2, 8) * HOUR, hub, town.mule(), round(sum * between(0.7, 0.98), 100), { channel: pick(['mobile', 'atm']), scheme: 'наживка' });
  },
  'пирамида'(town) {
    const { whole, between, pick } = town.random;
    const hub = town.mule(), profit = 1 + between(0.1, 0.4);
    let time = START + whole(1, 8) * DAY + between(9, 19) * HOUR, stake = whole(15, 60) * 1000, before = null;
    for (const person of town.crowd(whole(4, 8), hub)) {
      town.pay(time, person, hub, stake, { scheme: 'пирамида' });
      if (before) town.pay(time + between(3, town.dare(90, 1500)) * MINUTE, hub, before.person, before.stake * profit, { channel: pick(['mobile', 'web']), scheme: 'пирамида' });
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
      for (const to of receivers) if (from !== to) town.pay(start + between(0, town.dare(120, 400)) * MINUTE, from, to, round(spread(base, 0.25), 100), { scheme: 'стая' });
    });
  },
  'под копирку'(town) {
    const { whole, between, chance, pick } = town.random, people = [...town.crowd(whole(town.dare(4, 3), 7), null)];
    if (chance(0.5)) { // проверяют украденные карты: сначала мелочь, потом побольше
      const shop = pick(town.shops), small = whole(50, 90) * 10, more = small * whole(3, 12);
      let time = town.moment(0, 23);
      for (const person of people) {
        town.pay(time, person, shop, small, { channel: 'card', scheme: 'под копирку' });
        town.pay(time + between(0.2, town.dare(4, 30)) * MINUTE, person, shop, more, { channel: 'card', scheme: 'под копирку' });
        time += between(1, town.dare(6, 60)) * MINUTE;
      }
      return;
    }
    const steps = [{ to: town.mule(), amount: round(between(2500, 9000), 100) }];
    repeat(whole(2, 3), () => steps.push({ to: town.mule(), amount: round(steps.at(-1).amount * between(town.dare(2.4, 1.7), 4.5), 100) }));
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
    const far = pick(CITIES.filter(city => city !== from.city && ![city, from.city].every(name => ['Астана', 'Караганда'].includes(name))));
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
