"""Seeded, synthetic monthly KZT transfer statements and separate case labels."""
import argparse
import csv
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path
from random import Random

FIELDS = ("transaction_id", "timestamp", "sender_account", "receiver_account",
          "amount", "channel", "city", "sender_account_age_days")
LABELS = ("transaction_id", "label", "kind")
CITIES = ("Актобе", "Алматы", "Астана", "Шымкент", "Караганда", "Атырау", "Уральск")
DAY = 86400
HOUR = 3600
MIN = 60
DIGITAL = ("mobile", "mobile", "mobile", "web")

# Each scenario has two size parameters and an exact number of transfers.
# Select complete stories up front so the monthly budget never cuts one in half.
SCHEMES = {
    "relay":          ((3, 5), (2, 5), lambda hops, waves: hops * waves),
    "diamond":        ((3, 5), (2, 3), lambda arms, waves: 2 * arms * waves),
    "carousel":       ((3, 6), (2, 4), lambda people, laps: people * laps),
    "paid_return":    ((5, 10), (1, 1), lambda people, _: 2 * people),
    "card_clone":     ((3, 5), (2, 4), lambda cards, uses: cards * uses),
    "probe_drain":    ((4, 8), (1, 2), lambda people, large: people * (1 + large)),
    "fee_ladder":     ((5, 10), (1, 1), lambda people, _: people * 2),
    "task_scam":      ((3, 5), (1, 1), lambda people, _: people * 4),
    "split_limit":    ((2, 5), (3, 5), lambda days, parts: days * parts),
    "cash_pool":      ((9, 17), (1, 3), lambda donors, exits: donors + exits),
    "dormant_farm":   ((4, 7), (2, 3), lambda people, waves: people * waves),
    "copied_batch":   ((3, 5), (3, 5), lambda senders, payees: senders * payees),
}
TRAPS = ("payroll", "car_purchase", "gift", "rent", "seller", "family",
         "student", "trip", "night_shift", "taxi", "savings_club")


def choose_cases(r):
    names = r.sample(list(SCHEMES), r.choice([5, 6, 6, 7, 7, 7, 8, 8, 9]))
    for _ in range(2000):
        plan = []
        for name in names:
            a, b, size = SCHEMES[name]
            x, y = r.randint(*a), r.randint(*b)
            plan.append((name, x, y, size(x, y)))
        if 80 <= sum(case[3] for case in plan) <= 130:
            return plan
    raise RuntimeError("Could not allocate monthly cases")


@dataclass(eq=False)
class Account:
    code: str
    home: str
    age: int                       # at midnight on day zero
    intensity: float
    payday: int
    preferred: str
    away: dict = field(default_factory=dict)
    personal: bool = True
    sent: int = 0

    def city(self, day):
        return self.away.get(day, self.home)


class Month:
    def __init__(self, seed):
        self.r = r = Random(seed)
        self.i, self.pick = r.randint, r.choice
        self.start = datetime(self.i(2024, 2026), self.pick([4, 6, 9, 11]), 1)
        self.rows = []
        ids = iter(r.sample(range(100000, 1000000), 205))
        self.payday = self.i(2, 9)
        self.shops = {}
        for city in CITIES:
            self.shops[city] = [Account(f"A{next(ids)}", city, 2500, 0, 0, "web",
                                        personal=False) for _ in range(2)]
        self.people = []
        for _ in range(191):
            city = r.choices(CITIES, [18, 24, 19, 12, 11, 8, 8])[0]
            age = self.i(7, 100) if r.random() < .1 else self.i(101, 4200)
            self.people.append(Account(
                f"A{next(ids)}", city, age, min(8, r.lognormvariate(-.5, 1.12)),
                self.pick([self.payday, self.i(0, 14), self.i(15, 27)]),
                self.pick(["mobile"] * 6 + ["card"] * 2 + ["web", "atm"])))
        self.free = self.people.copy()
        self.busy = {p: [] for p in self.people}

    def take(self, city=None, personal=True):
        # Main roles are disjoint. People still do their ordinary shopping.
        p = self.free.pop()
        if city:
            p.home = city
        p.personal = personal
        return p

    def group(self, n, city=None, personal=True):
        return [self.take(city, personal) for _ in range(n)]

    def clock(self, day, lo=8, hi=22):
        return day * DAY + self.r.randrange(lo * HOUR, hi * HOUR)

    def days(self, count, lo=0, hi=29):
        return sorted(self.r.sample(range(lo, hi + 1), count))

    def amount(self, lo, hi, unit=1000):
        return self.i((lo + unit - 1) // unit, hi // unit) * unit

    def usual(self, factor=1.0, shopping=False):
        value = self.r.lognormvariate(9.11, .77) * factor
        while value > 62000:
            value = self.r.lognormvariate(9.11, .77) * factor
        unit = self.pick([1, 5, 10, 50] if shopping else [10, 100, 500, 1000, 1000])
        return max(unit, round(value / unit) * unit)

    def put(self, t, a, b, amount, channel=None, city=None, kind=None):
        day = t // DAY
        assert 0 <= day < 30 and min(a.age, b.age) + day >= 0
        assert a is not b and isinstance(amount, int) and amount > 0
        kind = kind or self.kind
        self.rows.append((t, a.code, b.code, amount, channel or self.pick(DIGITAL),
                          city or a.city(day), a.age + day, int(kind in SCHEMES), kind))
        a.sent += 1
        self.busy[a].append(t)

    def shop(self, t, p, amount=None, kind=None, channel="card", index=None):
        shops = self.shops[p.city(t // DAY)]
        self.put(t, p, self.pick(shops) if index is None else shops[index],
                 amount or self.usual(shopping=True), channel, kind=kind)

    def net(self, amount, min_bp, max_bp):
        return amount - round(amount * self.i(min_bp, max_bp) / 10000)

    def relay(self, hops, waves):
        route = self.group(hops)
        for d in self.days(waves, 1, 28):
            src = self.take()
            t = self.clock(d, 0 if self.r.random() < .25 else 8, 23)
            value = self.amount(90000, 780000, self.pick([100, 1000, 5000]))
            for j, dst in enumerate(route):
                if j:
                    t += self.i(3 * MIN, 95 * MIN)
                    value = self.net(value, 25, 400)
                self.put(t, src, dst, value)
                src = dst

    def diamond(self, arms, waves):
        src, dst = self.group(2)
        bridges = self.group(arms)
        for d in self.days(waves, 1, 28):
            t = self.clock(d, 6, 21)
            for mid in self.r.sample(bridges, arms):
                t += self.i(40, 20 * MIN)
                value = self.amount(35000, 240000, 100)
                self.put(t, src, mid, value)
                self.put(t + self.i(8 * MIN, 260 * MIN), mid, dst, self.net(value, 30, 380))

    def carousel(self, people, laps):
        ring = self.group(people)
        value = self.amount(140000, 970000)
        t = self.clock(self.i(0, 17))
        for _ in range(laps):
            for a, b in zip(ring, ring[1:] + ring[:1]):
                self.put(t, a, b, value)
                t += self.i(35 * MIN, 11 * HOUR)
                value = self.net(value, 10, 160)

    def paid_return(self, people, _):
        hub = self.take()
        commission = self.i(40, 330)
        for day in self.days(people, 0, 25):
            peer = self.take()
            value = self.amount(65000, 540000, 500)
            t = self.clock(day)
            self.put(t, hub, peer, value)
            self.put(t + self.i(8 * HOUR, 84 * HOUR), peer, hub,
                     self.net(value, commission, commission))

    def card_clone(self, cards, uses):
        home, remote = self.pick([("Актобе", "Алматы"), ("Алматы", "Астана"),
                                  ("Уральск", "Шымкент"), ("Караганда", "Атырау")])
        if self.r.random() < .5:
            home, remote = remote, home
        outlets = self.group(2, remote)
        first = self.i(3, 24)
        for p in self.group(cards, home):
            t = self.clock(self.i(first, first + 4), 9, 20)
            # The genuine local purchases bracket the use of the duplicate card.
            self.shop(t, p, kind="ordinary")
            for _ in range(uses):
                t += self.i(2 * MIN, 12 * MIN)
                ch = self.pick(["card", "card", "atm"])
                value = self.amount(12000, 95000, 1000 if ch == "atm" else 10)
                self.put(t, p, self.pick(outlets), value, ch, remote)
            self.shop(t + self.i(6 * MIN, 25 * MIN), p, kind="ordinary")

    def probe_drain(self, people, large):
        payee = self.take()
        start = self.i(2, 23)
        payee.age = self.i(0, 80) - start
        for p in self.group(people):
            t = self.clock(self.i(start, start + 5), 0, 24)
            ch = self.pick(DIGITAL)
            self.put(t, p, payee, self.amount(50, 950, 10), ch)
            for _ in range(large):
                t += self.i(2 * MIN, 190 * MIN)
                self.put(t, p, payee, self.amount(145000, 780000), ch)

    def fee_ladder(self, people, _):
        registration, insurance = self.group(2)
        price = self.amount(5000, 25000, 500)
        second = price * self.i(2, 6)
        for d in self.days(people, 1, 27):
            p = self.take()
            t = self.clock(d)
            self.put(t, p, registration, price, "mobile")
            self.put(t + self.i(40 * MIN, 36 * HOUR), p, insurance, second)

    def task_scam(self, people, _):
        recruiter, cashier = self.group(2)
        for d in self.days(people, 1, 27):
            p = self.take()
            t = self.clock(d, 8, 18)
            self.put(t, recruiter, p, self.amount(500, 3000, 50))
            t += self.i(5 * MIN, 3 * HOUR)
            stake = self.amount(5000, 25000, 500)
            self.put(t, p, cashier, stake)
            t += self.i(6 * MIN, 90 * MIN)
            self.put(t, recruiter, p, round(stake * self.i(110, 135) / 100))
            self.put(t + self.i(25 * MIN, 24 * HOUR), p, cashier, self.amount(60000, 360000))

    def split_limit(self, days, parts):
        p = self.take()
        targets = self.group(self.i(1, 3))
        limit = self.pick([50000, 100000, 200000, 300000, 500000])
        for d in self.days(days):
            t = self.clock(d, 6, 17)
            for j in range(parts):
                t += self.i(45, 75 * MIN)
                value = limit - self.amount(limit * 5 // 10000, limit * 6 // 100, 50)
                self.put(t, p, targets[j % len(targets)], value)

    def cash_pool(self, donors, exits):
        hub = self.take()
        day = self.i(3, 28)
        hub.age = self.i(0, 19) - day
        t = self.clock(day, 7, 13)
        span = self.i(HOUR, 12 * HOUR)
        total = 0
        for p, offset in zip(self.group(donors), sorted(self.r.sample(range(span), donors))):
            value = self.amount(16000, 125000, 500)
            self.put(t + offset, p, hub, value)
            total += value
        t += offset
        balance = self.net(total, 20, 600)
        for remaining in range(exits, 0, -1):
            t += self.i(3 * MIN, 47 * MIN)
            value = balance if remaining == 1 else round(balance / remaining * self.r.uniform(.7, 1.3))
            self.put(t, hub, self.take(), value)
            balance -= value

    def dormant_farm(self, people, waves):
        payee = self.take()
        sleepers = self.group(people, personal=False)
        for p in sleepers:
            p.age = self.i(365, 4000)
            self.shop(self.clock(self.i(0, 5)), p, self.amount(700, 7000, 10), "ordinary")
        for d in self.days(waves, 22, 29):
            t = self.clock(d, 0, 22)
            for p in self.r.sample(sleepers, people):
                t += self.i(28, 12 * MIN)
                self.put(t, p, payee, self.amount(60000, 490000), "web")

    def copied_batch(self, senders, payees):
        # The same irregular invoice amounts recur in the same beneficiary order.
        template = [(p, self.i(21001, 187999)) for p in self.group(payees)]
        for d in self.days(senders):
            src = self.take()
            t = self.clock(d, 7, 17)
            for dst, value in template:
                t += self.i(2 * MIN, 70 * MIN)
                self.put(t, src, dst, value, self.pick(["web", "web", "mobile"]))

    def payroll(self):
        employer = self.take(personal=False)
        employer.age = self.i(400, 4000)
        d = self.payday
        while (self.start.weekday() + d) % 7 >= 5:
            d -= 1
        t = self.clock(d, 9, 17)
        for p in self.group(self.i(14, 18), employer.home):
            p.payday = d
            p.intensity = max(.7, p.intensity)
            t += self.i(1, 47)
            self.put(t, employer, p, self.amount(145000, 610000, self.pick([1, 1000])), "web")

    def car_purchase(self):
        for _ in range(self.i(2, 4)):
            buyer = self.take()
            seller = self.take(buyer.home)
            self.put(self.clock(self.i(0, 29), 9, 19), buyer, seller,
                     self.amount(600000, 4000000, self.pick([10000, 50000, 100000])))

    def gift(self):
        host = self.take()
        d = self.i(2, 27)
        base = self.pick([3000, 5000, 10000, 15000])
        total = 0
        for p in self.group(self.i(7, 15), host.home):
            value = base * self.pick([1, 1, 1, 1, 2])
            total += value
            self.put(self.clock(self.i(d - 2, d)), p, host, value, "mobile")
        self.shop(self.clock(d + 1), host, round(total * self.r.uniform(.83, 1.15)))

    def rent(self):
        owner = self.take()
        total = 0
        for tenant in self.group(self.i(3, 5), owner.home):
            rent = self.amount(65000, 180000, 5000)
            total += rent
            self.put(self.clock(self.i(0, 6)), tenant, owner, rent)
        self.shop(self.clock(self.i(7, 12)), owner, round(total * self.r.uniform(.52, .91)),
                  channel="web")

    def seller(self):
        stall = self.take()
        supplier = self.take(stall.home)
        customers = self.group(self.i(7, 11), stall.home)
        start = self.i(0, 8)
        for week in range(self.i(2, 3)):
            day = start + 7 * week
            total = 0
            for customer in self.r.sample(customers, self.i(5, len(customers))):
                value = self.amount(2500, 32000, 100)
                total += value
                self.put(self.clock(day + self.i(0, 5), 9, 20), customer, stall, value, "mobile")
            self.put(self.clock(day + 6, 9, 17), stall, supplier,
                     round(total * self.r.uniform(.60, .86) / 100) * 100)

    def family(self):
        parent = self.take()
        child, relative = self.group(2, parent.home)
        for d in self.days(self.i(2, 4), 0, 28):
            t = self.clock(d)
            value = self.amount(15000, 90000)
            self.put(t, parent, child, value, "mobile")
            self.put(t + self.i(4 * MIN, 155 * MIN), child, relative,
                     value - self.pick([0, 0, 1000, 2000, 5000]), "mobile")
        self.put(self.clock(self.i(0, 29)), relative, parent, self.amount(2000, 9500, 500))

    def student(self):
        campus, home = self.pick([("Астана", "Караганда"), ("Караганда", "Астана")])
        p = self.take(campus)
        for d in range(30):
            weekday = (self.start.weekday() + d) % 7
            if weekday >= 5:
                p.away[d] = home
            if weekday in (2, 5, 6):
                self.shop(self.clock(d, 10, 19), p, self.amount(900, 13500, 10))

    def trip(self):
        p = self.take()
        city = self.pick([c for c in CITIES if c != p.home])
        start = self.i(2, 22)
        end = start + self.i(2, 5)
        self.shop(self.clock(start - 1, 8, 14), p)
        for d in range(start, end):
            p.away[d] = city
            for hour in self.r.sample([9, 13, 16, 19], self.i(1, 3)):
                self.shop(self.clock(d, hour, hour + 2), p)
        self.shop(self.clock(end, 14, 21), p)

    def night_shift(self):
        worker = self.take()
        shop = self.i(0, 1)
        for d in range(self.i(0, 3), 30, self.i(3, 4)):
            self.shop(self.clock(d, 0, 5), worker, self.amount(600, 6500, 10), index=shop)

    def taxi(self):
        driver = self.take()
        riders = self.group(self.i(10, 16), driver.home)
        for day in self.days(self.i(4, 6)):
            hours = sorted(self.r.sample(range(7, 23), self.i(3, 5)))
            for p, h in zip(self.r.sample(riders, len(hours)), hours):
                self.put(self.clock(day, h, h + 1), p, driver, self.amount(700, 4800, 50), "mobile")

    def savings_club(self):
        members = self.group(self.i(5, 8), self.pick(CITIES))
        stake = self.amount(10000, 50000, 5000)
        day = self.i(0, 7)
        for winner in members[:self.i(3, 4)]:
            for p in members:
                if p != winner:
                    self.put(self.clock(day), p, winner, stake, "mobile")
            day += 7

    def routine_time(self, p, day, shopping=False):
        # Allow overnight travel, including transfers around the flight itself.
        for _ in range(100):
            if p.away:
                t = self.clock(day, 9, 20)
            elif shopping:
                t = self.clock(day, 10, 21)
            else:
                low, high = self.r.choices([(0, 6), (6, 8), (8, 17), (17, 22), (22, 24)],
                                           [1, 3, 49, 43, 4])[0]
                t = self.clock(day, low, high)
            if all(abs(t - other) > 5 * MIN for other in self.busy[p]):
                return t
        raise RuntimeError("Unable to schedule regular transfer")

    def background(self):
        self.kind = "ordinary"
        people = [p for p in self.people if p.personal]
        established = [p for p in people if p.age >= 0]
        # A preferred local shop and a small circle of recurring recipients.
        friends, grocer, scale = {}, {}, {}
        for p in people:
            local = [q for q in established if q != p and q.home == p.home]
            others = [q for q in established if q != p]
            first = self.pick(local if local and self.r.random() < .77 else others)
            friends[p] = [first] + self.r.sample([q for q in others if q != first], 2)
            grocer[p] = self.i(0, 1)
            scale[p] = self.r.uniform(.78, 1.25)

        def everyday(p, d, shop=False, family=False):
            t = self.routine_time(p, d, shop)
            if shop or (not family and self.r.random() < .39):
                channel = "card" if shop else self.pick(["card", "card", "mobile", "web"])
                self.shop(t, p, self.usual(scale[p], True), channel=channel,
                          index=grocer[p] if self.r.random() < .75 else 1 - grocer[p])
            else:
                if family or self.r.random() < .73:
                    dst = self.pick(friends[p][:1] if family else friends[p])
                else:
                    dst = self.pick(established)
                    if dst == p:
                        dst = friends[p][0]
                channel = "mobile" if family else self.pick([p.preferred, p.preferred,
                                                             "mobile", "mobile", "atm", "web"])
                self.put(t, p, dst, self.usual(scale[p]), channel)

        # Everyone except the fourteen merchants has outgoing activity.
        # A portion of the sample shops weekly or sends support after payday.
        for p in people:
            if not p.sent:
                everyday(p, self.i(max(0, -p.age), 29))
        # Cover both local merchants even in less represented towns.
        used = {row[2] for row in self.rows}
        for city, shops in self.shops.items():
            for index, shop in enumerate(shops):
                if shop.code not in used:
                    candidates = [p for p in established if p.home == city and not p.away]
                    p = self.pick(candidates or established)
                    t = self.routine_time(p, self.i(0, 29), True)
                    self.put(t, p, shop, self.usual(shopping=True), "card" if candidates else "web")

        for p in self.r.sample(established, len(established)):
            if len(self.rows) > 990:
                break
            if p.intensity > .6 and self.r.random() < .49:
                for d in range(self.i(0, 6), 30, 7):
                    everyday(p, d, shop=True)
            if p.intensity > .32 and self.r.random() < .58:
                everyday(p, p.payday, family=True)
                everyday(p, (p.payday + self.i(9, 18)) % 30, family=True)

        weights = [p.intensity * (30 + min(p.age, 0)) for p in people]
        for p in self.r.choices(people, weights, k=1000 - len(self.rows)):
            day = self.i(max(0, -p.age), 29)
            if p.payday >= -p.age and self.r.random() < .14:
                day = p.payday
            everyday(p, day)

    def build(self):
        plan = choose_cases(self.r)
        for name, x, y, size in plan:
            self.kind = name
            before = len(self.rows)
            getattr(self, name)(x, y)
            assert sum(row[-2] for row in self.rows[before:]) == size
        traps = list(TRAPS[:2]) + self.r.sample(TRAPS[2:], self.i(3, 7))
        for name in traps:
            self.kind = name
            getattr(self, name)()
        self.background()
        assert len(self.rows) == 1000
        self.rows.sort(key=lambda row: row[0])

    def export(self, directory, seed):
        data_path = directory / f"exam-{seed}.csv"
        label_path = directory / f"exam-{seed}-labels.csv"
        with data_path.open("w", newline="", encoding="utf-8") as f, \
                label_path.open("w", newline="", encoding="utf-8") as g:
            data, labels = csv.writer(f), csv.writer(g)
            data.writerow(FIELDS)
            labels.writerow(LABELS)
            for index, (t, a, b, value, channel, city, age, flag, kind) in enumerate(self.rows, 1):
                stamp = self.start + timedelta(seconds=t)
                tid = f"T{index:06d}"
                data.writerow((tid, stamp.isoformat(sep=" "), a, b, value, channel, city, age))
                labels.writerow((tid, flag, kind))
        return self.verify(data_path, label_path)

    def verify(self, data_path, label_path):
        def read(path, columns):
            with path.open(encoding="utf-8", newline="") as f:
                reader = csv.reader(f, strict=True)
                assert tuple(next(reader)) == columns, path
                rows = list(reader)
            assert len(rows) == 1000, path
            return rows

        data = read(data_path, FIELDS)
        labels = read(label_path, LABELS)
        senders, receivers, days = set(), set(), set()
        counts = Counter()
        last = self.start
        for n, (row, label, original) in enumerate(zip(data, labels, self.rows), 1):
            tid, stamp, src, dst, value, channel, city, age = row
            key, flag, kind = label
            assert tid == key == f"T{n:06d}"
            when = datetime.strptime(stamp, "%Y-%m-%d %H:%M:%S")
            assert last <= when < self.start + timedelta(days=30)
            assert src != dst and value.isdigit() and int(value) > 0 and age.isdigit()
            assert channel in ("mobile", "atm", "card", "web") and city in CITIES
            assert kind in SCHEMES or kind in TRAPS or kind == "ordinary"
            assert flag == str(int(kind in SCHEMES))
            seconds = int((when - self.start).total_seconds())
            assert (seconds, src, dst, int(value), channel, city, int(age), int(flag), kind) == original
            senders.add(src)
            receivers.add(dst)
            days.add(when.day)
            counts[kind] += 1
            last = when
        assert len(senders | receivers) == 205 and len(receivers - senders) == 14
        assert len(days) == 30
        assert 5 <= len(counts.keys() & SCHEMES.keys()) <= 9
        assert 5 <= len(counts.keys() & set(TRAPS)) <= 9
        assert 80 <= sum(counts[k] for k in SCHEMES) <= 130
        return counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first_seed", type=int)
    parser.add_argument("count", type=int)
    parser.add_argument("out_dir", type=Path)
    args = parser.parse_args()
    if args.count < 1:
        parser.error("count must be positive")
    args.out_dir.mkdir(parents=True, exist_ok=True)
    totals, files = Counter(), Counter()
    positives = []
    for seed in range(args.first_seed, args.first_seed + args.count):
        month = Month(seed)
        month.build()
        counts = month.export(args.out_dir, seed)
        totals.update(counts)
        files.update(counts.keys())
        positives.append(sum(counts[k] for k in SCHEMES))
    print(f"{args.count} files, {sum(totals.values())} rows, "
          f"{sum(positives)} suspicious ({sum(positives) / (10 * args.count):.2f}%, "
          f"range {min(positives) / 10:.1f}–{max(positives) / 10:.1f}%)")
    print(f"{'kind':<18} {'label':>5} {'files':>6} {'rows':>7}")
    for kind in (*SCHEMES, *TRAPS, "ordinary"):
        print(f"{kind:<18} {int(kind in SCHEMES):5} {files[kind]:6} {totals[kind]:7}")


if __name__ == "__main__":
    main()
