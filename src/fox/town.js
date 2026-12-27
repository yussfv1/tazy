// Выдуманный город: люди, магазины, обычные переводы, ловушки (зарплата, подарок, покупка) и схемы мошенников.
// Нужен, чтобы честно проверять пса на данных, которых он раньше не видел. Настоящий файл здесь не используется.
import { MINUTE, HOUR, DAY } from '../core/words.js';
import { CITIES, START, repeat, round } from './places.js';
import { SCHEMES } from './schemes.js';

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
        const moment = time + between(0, 90) * MINUTE;
        const worker = pick(this.people);
        const amount = round(base * between(0.8, 1.9), 500);
        this.pay(moment, company, worker, amount, { channel: 'web', trap: 'зарплата' });
      });
    });
    repeat(whole(0, 2), () => { // сбор на подарок
      const hero = pick(this.settled), time = this.moment(), sum = pick([1000, 2000, 3000, 5000, 10000]);
      for (const guest of this.crowd(whole(6, 18), hero))
        this.pay(time + between(0, 30) * HOUR, guest, hero, sum, { trap: 'подарок' });
    });
    repeat(whole(1, 5), () => { // крупная покупка
      const moment = this.moment();
      const person = pick(this.settled);
      const shop = pick(this.shops);
      const amount = between(300, 5000) * 1000;
      this.pay(moment, person, shop, amount, { channel: pick(['card', 'web']), trap: 'покупка' });
    });
    repeat(whole(0, 3), () => { // вернул долг другу
      const person = pick(this.settled);
      this.pay(this.moment(), person, this.other(person), round(person.usual * between(3, 7), 500), { trap: 'долг' });
    });
  }

  hour() {
    const { next, between } = this.random, dice = next();
    return dice < 0.05
      ? between(0, 6)
      : dice < 0.12
      ? between(6, 9)
      : dice < 0.95
      ? between(9, 21.5)
      : between(21.5, 24);
  }

  /** Сколько деньги лежат на счёте посредника и сколько он оставляет себе. */
  pause() { return (this.hard ? 4 * 700 ** this.random.next() : this.random.between(4, 90)) * MINUTE; }
  fee() { return this.random.between(0.005, this.hard ? 0.28 : 0.12); }
  moment(from = 8.5, to = 21) {
    return START + this.random.whole(1, this.days - 3) * DAY + this.random.between(from, to) * HOUR;
  }
  other(person) { let found = person; while (found === person) found = this.random.pick(this.people); return found; }
  /** Обычный мошенник держится первого числа, а осторожный второго. */
  dare(bold, careful) { return this.hard ? careful : bold; }
  mule() { return this.random.chance(0.75) ? this.account(this.random.whole(2, 45)) : this.random.pick(this.people); }
  crowd(size, except) {
    const found = new Set();
    while (found.size < size) { const person = this.other(except); found.add(person); } return found;
  }
}
