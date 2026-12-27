#!/usr/bin/env python3
"""Generate and independently re-read a set of labelled monthly transfer ledgers."""
import argparse
import csv
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from math import log
from pathlib import Path
from random import Random

FIELDS = "transaction_id timestamp sender_account receiver_account amount channel city sender_account_age_days".split()
KEY = ["transaction_id", "label", "kind"]
CITIES = "Алматы Астана Шымкент Караганда Актобе Атырау Уральск".split()
CHANNELS = "mobile atm card web".split()
FMT = "%Y-%m-%d %H:%M:%S"
DAY, HOUR, MIN = 86400, 3600, 60
ROWS = 1000


def at(day, hour=0):
    return (day - 1) * DAY + hour * HOUR


def require(condition, message):
    if not condition:
        raise ValueError(message)


@dataclass(eq=False)
class Account:
    code: str
    city: str
    opened: int                    # day number, possibly before this month
    typical: float
    weight: float
    payday: int
    preferred: str
    blocked: set = field(default_factory=set)
    contacts: list = field(default_factory=list)
    days: list = field(default_factory=list)
    routine: list = field(default_factory=list)
    shopping: list = field(default_factory=list)
    store: "Account" = None


class Month:
    def __init__(self, seed):
        self.r = r = Random(seed)
        self.start = datetime(r.randint(2024, 2026), r.choice([4, 6, 9, 11]), 1)
        self.rows = []
        self.kind = "ordinary"
        self.sent = Counter()
        self.used_times = set()
        codes = iter(r.sample(range(10000000, 100000000), 205))

        def account(city):
            return Account(f"A{next(codes)}", city, 1 - r.randint(45, 4200),
                           r.lognormvariate(log(9100), .40),
                           min(9, r.lognormvariate(-.35, 1.05)),
                           r.choice([1, 3, 5, 7, 10, 15, 20, 25]),
                           r.choices(CHANNELS, [63, 6, 22, 9])[0])

        self.shops = {city: [account(city), account(city)] for city in CITIES}
        self.people = [account(city) for city, size in zip(CITIES, [44, 36, 28, 24, 22, 20, 17])
                       for _ in range(size)]
        r.shuffle(self.people)
        self.free = self.people.copy()

    def take(self, n=1, city=None):
        pool = [p for p in self.free if city is None or p.city == city]
        group = self.r.sample(pool, n)
        for p in group:
            self.free.remove(p)
        return group

    def local(self, n):
        counts = Counter(p.city for p in self.free)
        options = [c for c in CITIES if counts[c] >= n]
        city = self.r.choices(options, [counts[c] for c in options])[0]
        return self.take(n, city)

    def one(self):
        return self.take()[0]

    def shop(self, p):
        return self.r.choice(self.shops[p.city])

    def recent(self, p, day):
        p.opened = day - self.r.randint(0, 12)

    def time(self, day, first=8, last=21):
        return self.r.randrange(at(day, first), at(day, last + 1))

    def money(self, low, high, step=1000):
        return self.r.randint(low // step, high // step) * step

    def net(self, amount, low=35, high=480):
        # A retained share in basis points. Rounding differs between transfers.
        step = self.r.choice([1, 10, 100, 500])
        return round(amount * (10000 - self.r.randint(low, high)) / (10000 * step)) * step

    def add(self, when, a, b, amount, channel=None, city=None, kind=None):
        while when in self.used_times:
            when += 1
        day = when // DAY + 1
        require(1 <= day <= 30 and day >= max(a.opened, b.opened),
                f"{self.kind}: invalid day {day} for {a.code}, {b.code}")
        self.used_times.add(when)
        self.rows.append((when, a, b, amount, channel or a.preferred, city or a.city,
                          kind or self.kind))
        self.sent[a] += 1
        a.blocked.add(day)

    def baseline(self, p, before):
        # Normal history for a customer whose later activity changes.
        store = self.shop(p)
        for day in self.r.sample(range(1, before), self.r.randint(2, 4)):
            self.add(self.time(day), p, store, self.money(1800, 19400, 100),
                     self.r.choice(["card", "mobile"]), kind="ordinary")

    def broker(self, n):
        r = self.r
        demo, fund, fee = self.take(3)
        for victim in self.take(n):
            d = r.randint(6, 20)
            self.baseline(victim, d)
            capital = self.money(115000, 780000, 5000)
            self.add(self.time(d, 9, 20), victim, demo, self.money(5000, 25000), "mobile")
            d += r.randint(1, 5)
            self.add(self.time(d), victim, fund, capital, r.choice(["web", "mobile"]))
            tax = round(capital * r.randint(6, 23) / 10000) * 100
            self.add(self.time(d + r.randint(1, 4)), victim, fee, tax, "mobile")

    def invoice_switch(self, n):
        r = self.r
        substitute, exit_account = self.take(2)
        clients, usual = self.take(n), self.take(n)
        amounts = [self.money(14500, 48000, 500) for _ in clients]
        start = r.randint(1, 7)
        period = r.randint(5, 7)
        for k in range(4):
            d = start + period * k
            times = [self.time(d, 8, 16) for _ in clients]
            for t, payer, original, value in zip(times, clients, usual, amounts):
                if k < 2:
                    self.add(t, payer, original, value, payer.preferred, kind="ordinary")
                else:
                    self.add(t, payer, substitute, value, payer.preferred)
            if k >= 2:
                self.add(max(times) + r.randint(300, 9400), substitute, exit_account,
                         self.net(sum(amounts)), r.choice(["web", "mobile"]))

    def cloned_card(self, n, uses):
        r = self.r
        west, east = CITIES[4:], CITIES[:4]
        home, away = r.choice([(west, east), (east, west)])
        remote = r.choice(away)
        terminal = r.choice(self.shops[remote])
        receiver, = self.take(city=remote)
        group = r.sample([p for p in self.free if p.city in home], n)
        day = r.randint(8, 28)
        t = self.time(day, 9, 18)
        for victim in group:
            self.free.remove(victim)
            self.baseline(victim, t // DAY + 1)
            start = t
            for i in range(uses):
                last = i == uses - 1
                value = self.money(20000, 125000, 5000) if last else self.money(2100, 36400, 100)
                self.add(t, victim, receiver if last else terminal, value,
                         "atm" if last else "card", remote)
                t += r.randint(35, 315)
            local = r.choice([start - r.randint(6 * MIN, 80 * MIN), t + r.randint(4 * MIN, 50 * MIN)])
            self.add(local, victim, self.shop(victim), self.money(1200, 14800, 100),
                     "card", kind="ordinary")
            t += r.randint(100, 1200)

    def carousel(self, size, loops):
        r = self.r
        group = self.take(size)
        t = self.time(r.randint(2, 23), 6, 22)
        value = self.money(94000, 860000, 2000)
        for _ in range(loops):
            for i, p in enumerate(group):
                self.add(t, p, group[(i + 1) % size], value, r.choice([p.preferred, "mobile", "web"]))
                value = self.net(value, 10, 185)
                t += r.randint(4 * MIN, 125 * MIN)
            t += r.randint(1, 13) * HOUR

    def funnel(self, n):
        r = self.r
        source, hub, end = self.take(3)
        branches = self.take(n)
        d = r.randint(5, 28)
        t = self.time(d, 6, 22)
        total = last = 0
        for p in branches:
            if r.random() < .45:
                self.recent(p, d)
            value = self.money(31000, 218000, 500)
            self.add(t, source, p, value, r.choice(["web", "mobile"]))
            forwarded = self.net(value, 50, 750)
            out = t + r.randint(3 * MIN, 130 * MIN)
            self.add(out, p, hub, forwarded, r.choice(["atm", "mobile", p.preferred]))
            total += forwarded
            last = max(last, out)
            t += r.randint(30, 840)
        self.add(last + r.randint(240, 6200), hub, end, self.net(total), "web")

    def relay(self, hops, waves):
        r = self.r
        path = self.take(hops)
        d = r.randint(5, 18)
        self.recent(r.choice(path[:-1]), d)
        for origin in self.take(waves):
            t = self.time(d, 0, 23)
            value = self.money(78000, 625000)
            for target in path:
                self.add(t, origin, target, value, r.choice([origin.preferred, "mobile", "web", "atm"]))
                t += r.randint(95, 5400)
                value = self.net(value, 20, 620)
                origin = target
            d += r.randint(1, 3)

    def structuring(self, n, parts):
        r = self.r
        hub, recipient = self.take(2)
        limit = r.choice([50000, 100000, 150000, 200000, 250000, 300000, 500000])
        d = r.randint(3, 19)
        for payer in self.take(n):
            t = self.time(d, 7, 21)
            total = 0
            for _ in range(parts):
                value = limit - r.randint(1, limit // 2500) * 100
                self.add(t, payer, hub, value, r.choice([payer.preferred, "mobile", "atm"]))
                total += value
                t += r.randint(75, 4100)
            self.add(t, hub, recipient, self.net(total, 40, 410), r.choice(["web", "mobile"]))
            d += r.randint(1, 3)

    def pyramid(self, n):
        r = self.r
        desk, successor = self.take(2)
        rate = r.randint(9, 32)
        start = r.randint(1, 6)
        for first, second in zip(self.take(n), self.take(n)):
            stake = self.money(45000, 210000, 5000)
            self.add(self.time(start + r.randint(0, 3)), first, desk, stake, "mobile")
            t = self.time(start + r.randint(6, 13), 8, 18)
            payout = stake * (100 + rate) // 100
            self.add(t, second, desk, payout + self.money(2000, 28000), "mobile")
            self.add(t + r.randint(250, 7700), desk, first, payout, r.choice(["mobile", "web"]))
            self.add(t + r.randint(1, 7) * DAY, first, successor,
                     payout + self.money(10000, 85000), "mobile")

    def takeover(self, n, debits):
        r = self.r
        probe, left, right = self.take(3)
        day = r.randint(10, 25)
        self.recent(right, day)
        for victim in self.take(n):
            self.baseline(victim, day)
            t = self.time(day + r.randint(0, 3), 0, 23)
            channel = "web" if victim.preferred != "web" else "mobile"
            self.add(t, victim, probe, self.money(100, 1900, 50), channel)
            for j in range(debits):
                t += r.randint(25, 610)
                self.add(t, victim, [left, right][j % 2], self.money(42000, 292000, 500),
                         channel)

    def fake_shop(self, n):
        r = self.r
        tills = self.take(2)
        hub, end = self.take(2)
        d = r.randint(4, 26)
        price = self.money(6900, 45900, 100)
        self.recent(tills[0], d)
        self.recent(tills[1], d)
        total = 0
        customers = self.take(n)
        for i, till in enumerate(tills):
            t = self.time(d + i, 8, 13)
            subtotal = 0
            for buyer in customers[i::2]:
                value = price * r.choice([1, 1, 1, 1, 2])
                self.add(t, buyer, till, value, r.choice(["mobile", "card"]))
                subtotal += value
                t += r.randint(150, 2680)
            sent = self.net(subtotal, 5, 270)
            self.add(t, till, hub, sent, "mobile")
            total += sent
        self.add(t + r.randint(80, 3900), hub, end, self.net(total), "atm")

    def task_scam(self, n):
        r = self.r
        recruiter, desk, final = self.take(3)
        for victim in self.take(n):
            t = self.time(r.randint(4, 26), 8, 17)
            self.add(t, recruiter, victim, self.money(400, 2500, 100), "mobile")
            t += r.randint(5 * MIN, 110 * MIN)
            trial = self.money(3000, 14500, 500)
            self.add(t, victim, desk, trial, "mobile")
            t += r.randint(160, 3100)
            self.add(t, desk, victim, trial * (100 + r.randint(10, 35)) // 100,
                     r.choice(["mobile", "web"]))
            self.add(t + r.randint(900, 28 * HOUR), victim, final,
                     self.money(36000, 185000), "mobile")

    # Legitimate events. Use local cohorts for colleagues, customers and tenants.
    def payroll(self):
        r = self.r
        count = r.choice([14, 15, 16, 16, 16, 17, 18])
        company, *staff = self.local(count + 1)
        self.company = company
        day = r.randint(3, 12)
        t = self.time(day, 9, 16)
        base = self.money(145000, 295000, 5000)
        for employee in staff:
            employee.payday = day
            amount = round(base * r.uniform(.85, 2.1) / 100) * 100
            self.add(t, company, employee, amount, "web")
            t += r.randint(1, 68)

    def car_purchase(self):
        r = self.r
        for _ in range(r.randint(2, 4)):
            buyer, seller = self.local(2)
            self.add(self.time(r.randint(2, 29), 9, 18), buyer, seller,
                     self.money(600000, 4000000, 10000), r.choice(["web", "mobile"]))

    def gift_pool(self):
        r = self.r
        organizer, *friends = self.local(r.randint(7, 14))
        day = r.randint(3, 26)
        share = r.choice([2000, 3000, 5000, 7000, 10000, 15000])
        total = 0
        for friend in friends:
            amount = share * r.choice([1, 1, 1, 1, 2])
            total += amount
            self.add(self.time(day + r.randint(0, 2)), friend, organizer, amount, "mobile")
            friend.contacts.append(organizer)
        self.add(self.time(day + 3, 11, 20), organizer, self.shop(organizer),
                 total + self.money(500, 9500, 100), "card")

    def landlord(self):
        r = self.r
        owner, *tenants = self.local(r.randint(3, 6))
        total = 0
        for tenant in tenants:
            rent = self.money(75000, 235000, 5000)
            self.add(self.time(r.randint(1, 9)), tenant, owner, rent, r.choice(["web", "mobile"]))
            total += rent
        self.add(self.time(r.randint(10, 15)), owner, self.one(),
                 round(total * r.uniform(.55, .92) / 100) * 100, "web")

    def bazaar(self):
        r = self.r
        seller, *buyers = self.local(r.randint(10, 19))
        supplier = self.one()
        day = r.randint(1, 20)
        total = 0
        for buyer in buyers:
            price = self.money(2300, 34500, 100)
            self.add(self.time(day + r.randint(0, 6), 9, 18), buyer, seller, price,
                     r.choice(["mobile", "mobile", "card"]))
            total += price
        self.add(self.time(day + r.randint(7, 9)), seller, supplier,
                 round(total * r.uniform(.47, .84) / 1000) * 1000, "mobile")
        seller.contacts.append(supplier)

    def family_help(self):
        r = self.r
        parent, child, relative = self.take(3)
        parent.contacts.append(child)
        child.contacts.extend([relative, parent])
        relative.contacts.append(child)
        day = r.randint(1, 6)
        for k in range(r.randint(2, 4)):
            t = self.time(day + 7 * k, 8, 19)
            amount = self.money(18000, 88000)
            self.add(t, parent, child, amount, "mobile")
            self.add(t + r.randint(4 * MIN, 180 * MIN), child, relative,
                     amount - self.money(0, 6000, 500), "mobile")
        self.add(self.time(29), relative, child, self.money(2000, 9000), "mobile")

    def student(self):
        r = self.r
        p = self.one()
        # Campus on weekdays, home on selected weekends.
        home = r.choice(["Астана", "Караганда"])
        campus = "Караганда" if home == "Астана" else "Астана"
        p.city = campus
        p.blocked.update(range(1, 31))
        saturdays = [d for d in range(2, 29) if (self.start + timedelta(days=d - 1)).weekday() == 5]
        for sat in r.sample(saturdays, r.randint(2, min(4, len(saturdays)))):
            for day, city in [(sat - 1, campus), (sat, home), (sat + 2, campus)]:
                self.add(self.time(day, 10, 17), p, r.choice(self.shops[city]),
                         self.money(700, 13500, 100), "card", city)

    def trip(self):
        r = self.r
        p = self.one()
        away = r.choice([city for city in CITIES if city != p.city])
        d = r.randint(3, 20)
        duration = r.randint(2, 6)
        p.blocked.update(range(d, d + duration + 2))
        self.add(self.time(d, 7, 12), p, self.shop(p), self.money(2500, 12800, 100), "card")
        for day in range(d + 1, d + duration + 1):
            for hour in r.sample(range(9, 22), r.randint(1, 3)):
                self.add(self.time(day, hour, hour), p, r.choice(self.shops[away]),
                         self.money(1200, 38500, 100), "card", away)
        self.add(self.time(d + duration + 1, 14, 21), p, self.shop(p),
                 self.money(1500, 20500, 100), "card")

    def night_shift(self):
        r = self.r
        p = self.one()
        store = self.shop(p)
        interval = r.randint(2, 4)
        for day in range(r.randint(1, 4), 31, interval):
            self.add(self.time(day, 0, 5), p, store, self.money(600, 8800, 100),
                     r.choice(["card", "mobile"]))

    def taxi(self):
        r = self.r
        driver, *passengers = self.local(r.randint(10, 18))
        days = r.sample(range(1, 31), r.randint(3, 6))
        slots = r.sample([(d, h) for d in days for h in range(7, 23)], len(passengers))
        for rider, (day, hour) in zip(passengers, slots):
            self.add(self.time(day, hour, hour), rider, driver, self.money(700, 4700, 100), "mobile")

    def installments(self):
        r = self.r
        buyer, seller = self.local(2)
        amount = r.choice([49000, 49900, 99000, 99900, 149000, 199000])
        start = r.randint(1, 6)
        for k in range(r.randint(2, 4)):
            self.add(self.time(start + k * 7), buyer, seller, amount, "mobile")
        self.add(self.time(29), buyer, seller, self.money(3000, 32000), "mobile")

    def background(self):
        r = self.r
        # A few new customers with no connection to a special event.
        for p in r.sample(self.free, min(len(self.free), r.randint(5, 13))):
            self.recent(p, r.randint(14, 25))

        active = []
        for p in self.people:
            p.days = [d for d in range(max(1, p.opened), 31) if d not in p.blocked]
            if p is self.company or not p.days:
                continue
            active.append(p)
            neighbors = [q for q in self.people if q is not p and q.city == p.city
                         and q is not self.company and q.opened <= max(1, p.opened)]
            p.contacts.extend(r.sample(neighbors, min(len(neighbors), r.randint(1, 3))))
            p.routine = [d for d in p.days if (d - p.payday) % 30 < 3]
            weekly = r.randrange(7)
            p.shopping = [d for d in p.days if d % 7 == weekly]
            p.store = self.shop(p)

        def ordinary(p, store=None):
            typ = r.random()
            if store or (typ < .23 and p.shopping):
                b = store or p.store
                channel = r.choice(["card", "card", "mobile"])
            elif typ < .39:
                b = self.shop(p)
                channel = r.choice(["card", "mobile", p.preferred])
            elif typ < .80 and p.contacts:
                b = r.choice(p.contacts[:2] if r.random() < .7 else p.contacts)
                channel = r.choice(["mobile", "mobile", p.preferred])
            else:
                b = r.choice(self.people)
                while b is p or b is self.company or b.opened > max(1, p.opened):
                    b = r.choice(self.people)
                channel = r.choice([p.preferred, p.preferred, "mobile", "atm", "web"])
            if b is p.store and p.shopping:
                choices = p.shopping
            elif p.routine and r.random() < .32:
                choices = p.routine
            else:
                choices = p.days
            d = r.choice(choices)
            if r.random() < .92:
                t = self.time(d, 8, 21)
            elif r.random() < .78:
                t = self.time(d, *r.choice([(6, 7), (22, 23)]))
            else:
                t = self.time(d, 0, 5)
            # Avoid coincident independent purchases in a person's ordinary schedule.
            for _ in range(10):
                if all(abs(t - other) > 12 * MIN for other in booked[p]):
                    break
                t = self.time(r.choice(p.days), 8, 21)
            booked[p].append(t)
            unit = r.choice([1, 10, 50, 100, 100] if channel == "card"
                            else [50, 100, 100, 500, 1000, 1000])
            while True:
                amount = round(r.lognormvariate(log(p.typical), .69) / unit) * unit
                if 300 <= amount <= 59000:
                    break
            self.add(t, p, b, amount, channel)

        booked = {p: [] for p in active}
        self.kind = "ordinary"
        for city, pair in self.shops.items():
            locals_ = [p for p in active if p.city == city]
            for store in pair:
                ordinary(r.choice(locals_), store)
        for p in active:
            if not self.sent[p]:
                ordinary(p)
        for p in r.choices(active, [p.weight for p in active], k=ROWS - len(self.rows)):
            ordinary(p)

    def build(self):
        r = self.r
        selected = r.sample(list(SCHEMES), r.randint(5, 9))
        # Vary the number of actors and repetitions jointly. Never truncate a story.
        while True:
            plan = {name: r.choice(SCHEMES[name]) for name in selected}
            if 80 <= sum(size for size, _ in plan.values()) <= 130:
                break
        traps = ["payroll", "car_purchase"] + r.sample(TRAPS[2:], r.randint(3, 7))
        # Reserve the groups with geographical constraints first.
        order = ["cloned_card", "payroll", "bazaar", "taxi", "gift_pool", "landlord"]
        for name in dict.fromkeys(order + selected + traps):
            if name in plan:
                expected, args = plan[name]
            elif name in traps:
                expected, args = None, ()
            else:
                continue
            self.kind = name
            before = len(self.rows)
            getattr(self, name)(*args)
            if expected:
                actual = sum(row[-1] == name for row in self.rows[before:])
                require(actual == expected, f"{name}: incomplete event")
        self.background()
        return sorted(self.rows, key=lambda row: row[0])


# Each option gives the complete event size and the arguments for its story.
SCHEMES = {
    "broker": [(3*n, (n,)) for n in range(4, 8)],
    "invoice_switch": [(2*n+2, (n,)) for n in range(4, 9)],
    "cloned_card": [(n*k, (n, k)) for n in range(3, 7) for k in range(2, 5)],
    "carousel": [(n*k, (n, k)) for n in range(3, 7) for k in range(3, 5)],
    "funnel": [(2*n+1, (n,)) for n in range(4, 10)],
    "relay": [(n*k, (n, k)) for n in range(3, 7) for k in range(2, 5)],
    "structuring": [(n*(k+1), (n, k)) for n in range(2, 5) for k in range(3, 7)],
    "pyramid": [(4*n, (n,)) for n in range(3, 7)],
    "takeover": [(n*(k+1), (n, k)) for n in range(3, 6) for k in range(2, 4)],
    "fake_shop": [(n+3, (n,)) for n in range(9, 19)],
    "task_scam": [(4*n, (n,)) for n in range(3, 6)],
}
TRAPS = ["payroll", "car_purchase", "gift_pool", "landlord", "bazaar",
         "family_help", "student", "trip", "night_shift", "taxi", "installments"]


def records(month, events):
    for i, (t, a, b, amount, channel, city, kind) in enumerate(events, 1):
        tid = f"T{i:06d}"
        stamp = (month.start + timedelta(seconds=t)).strftime(FMT)
        age = t // DAY + 1 - a.opened
        yield ([tid, stamp, a.code, b.code, str(amount), channel, city, str(age)],
               [tid, str(int(kind in SCHEMES)), kind])


def write_pair(paths, month, events):
    with paths[0].open("w", encoding="utf-8", newline="") as data, \
            paths[1].open("w", encoding="utf-8", newline="") as key:
        tx, labels = csv.writer(data), csv.writer(key)
        tx.writerow(FIELDS)
        labels.writerow(KEY)
        for row, label in records(month, events):
            tx.writerow(row)
            labels.writerow(label)


def read_csv(path, header):
    with path.open(encoding="utf-8", newline="") as file:
        reader = csv.reader(file, strict=True)
        require(next(reader, None) == header, f"{path}: wrong columns")
        rows = list(reader)
    require(len(rows) == ROWS and all(len(row) == len(header) for row in rows),
            f"{path}: wrong dimensions")
    return rows


def verify(paths, month, events):
    tx, labels = [read_csv(p, h) for p, h in zip(paths, [FIELDS, KEY])]
    ids = [f"T{i:06d}" for i in range(1, ROWS + 1)]
    require([row[0] for row in tx] == ids == [row[0] for row in labels],
            "non-unique, missing or unordered transaction IDs")
    require(list(zip(tx, labels)) == list(records(month, events)), "round trip failed")

    counts, opened, received, ordinary = Counter(), {}, {}, []
    previous = month.start
    days = set()
    for row, (_, label, kind) in zip(tx, labels):
        tid, stamp, a, b, value, channel, city, age = row
        t = datetime.strptime(stamp, FMT)
        require(previous <= t < month.start + timedelta(days=30) and t.strftime(FMT) == stamp,
                f"{tid}: time out of order or out of range")
        previous = t
        days.add(t.day)
        require(a and b and a != b and value.isdigit() and int(value) > 0,
                f"{tid}: invalid transfer")
        require(city in CITIES and channel in CHANNELS, f"{tid}: invalid location or channel")
        require(age.isdigit() and opened.setdefault(a, t.day - int(age)) == t.day - int(age),
                f"{tid}: inconsistent age")
        received.setdefault(b, t.day)
        require((label == "1" and kind in SCHEMES) or
                (label == "0" and (kind in TRAPS or kind == "ordinary")), f"{tid}: label")
        counts[kind] += 1
        if kind == "ordinary":
            ordinary.append(int(value))
    require(len(days) == 30 and len(opened) == 191 and len(received.keys() - opened.keys()) == 14,
            "unexpected day or account coverage")
    require(all(opened.get(p, 0) <= d for p, d in received.items()), "receipt before opening")
    for group in (SCHEMES, TRAPS):
        require(5 <= len(counts.keys() & set(group)) <= 9, "wrong event count")
    positives = sum(counts[name] for name in SCHEMES)
    require(.08 <= positives / ROWS <= .13, "wrong positive share")
    return counts, positives, ordinary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first_seed", type=int)
    parser.add_argument("count", type=int)
    parser.add_argument("out_dir", type=Path)
    args = parser.parse_args()
    if args.count < 1:
        parser.error("count must be positive")
    args.out_dir.mkdir(parents=True, exist_ok=True)
    totals, frequency, shares, amounts = Counter(), Counter(), [], []
    for seed in range(args.first_seed, args.first_seed + args.count):
        paths = [args.out_dir / f"exam-{seed}{suffix}.csv" for suffix in ("", "-labels")]
        month = Month(seed)
        events = month.build()
        write_pair(paths, month, events)
        counts, positives, ordinary = verify(paths, month, events)
        totals.update(counts)
        frequency.update(counts.keys())
        shares.append(100 * positives / ROWS)
        amounts.extend(ordinary)

    amounts.sort()
    print(f"Verified {args.count} pairs, {sum(totals.values())} transfers, "
          f"label 1 per file {min(shares):.1f}–{max(shares):.1f}%")
    print("Ordinary KZT", *(f"p{q}={amounts[(q*len(amounts)-1)//100]}" for q in (50, 90, 99)))
    print(f"{'kind':<20}{'label':>6}{'files':>8}{'rows':>9}")
    for kind in [*SCHEMES, *TRAPS, "ordinary"]:
        print(f"{kind:<20}{int(kind in SCHEMES):>6}{frequency[kind]:>8}{totals[kind]:>9}")


if __name__ == "__main__":
    main()
