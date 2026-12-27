#!/usr/bin/env python3
"""Build and audit independent, labelled September transfer ledgers."""
import argparse
import csv
import math
import random
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from pathlib import Path

START = datetime(2026, 9, 1)
DAY = 86400
CITIES = "Актобе Алматы Астана Шымкент Караганда Атырау Уральск".split()
CHANNELS = "mobile atm card web".split()
HEADER = "transaction_id timestamp sender_account receiver_account amount channel city sender_account_age_days".split()
KEY = ["transaction_id", "label", "kind"]
SCHEMES = ("mule_chain", "split_merge", "round_trip", "structuring", "collection",
           "takeover", "card_clone", "paired_scam", "dormant", "double_charge",
           "pyramid", "new_network")
TRAPS = ("payroll", "gift", "purchase", "rent", "seller", "family", "student",
         "trip", "night_shift", "taxi", "instalments")


class Retry(Exception):
    """Resample the stories as a whole if they don't fit this month's budget."""


class Month:
    # Day indices and times in seconds are local, relative to September 1.
    def __init__(self, r, size, people, merchants):
        self.r, self.n = r, size
        self.ids = [f"A{x:05d}" for x in r.sample(range(10000, 100000), people + merchants)]
        self.people = range(people)
        self.shops = list(range(people, len(self.ids)))
        self.pool = list(self.people)
        r.shuffle(self.pool)
        self.contacts = self.take(8)
        self.home = r.choices(CITIES, [19, 24, 19, 13, 10, 8, 7], k=people)
        self.age = [r.randint(0, 3600) for _ in self.people]
        self.scale = [r.lognormvariate(0, .34) for _ in self.people]
        self.payday = [r.choice([4, 9, 14, 24, r.randint(1, 11)]) for _ in self.people]
        self.preferred = [r.choices(CHANNELS, [54, 4, 33, 9])[0] for _ in self.people]
        self.favorite = [r.choice(self.local_shops(i)) for i in self.people]
        self.rows = []
        self.busy = defaultdict(list)
        self.exclusive = set()  # These stories supply their own sender history.
        self.kind = "ordinary"

    def take(self, count, city=None):
        if len(self.pool) < count:
            raise Retry
        group = [self.pool.pop() for _ in range(count)]
        if city:
            for i in group:
                self.home[i] = city
                self.favorite[i] = self.r.choice(self.local_shops(i))
        return group

    def local_shops(self, i, city=None):
        c = CITIES.index(city or self.home[i])
        # One or two local merchants per city, plus a separate biller nationwide.
        return self.shops[c:-1:len(CITIES)]

    def far(self, i):
        # Pairs across Kazakhstan, never neighbouring cities.
        west, east = [CITIES[0], *CITIES[5:]], CITIES[1:5]
        return self.r.choice(east if self.home[i] in west else west)

    def at(self, day, start=8, end=22):
        return day * DAY + self.r.randrange(start * 3600, end * 3600)

    def gap(self, low, high):
        return self.r.randint(low * 60, high * 60)

    def amount(self, low, high, unit=100):
        return self.r.randint(low // unit, high // unit) * unit

    def net(self, value, low=.004, high=.065):
        unit = self.r.choice([1, 10, 100])
        return round(value * (1 - self.r.uniform(low, high)) / unit) * unit

    def channel(self, i):
        if self.r.random() < .6 and self.preferred[i] != "card":
            return self.preferred[i]
        return self.r.choices(["mobile", "web", "atm"], [72, 21, 7])[0]

    def add(self, t, a, b, value, channel=None, city=None, kind=None):
        assert 0 <= t < 30 * DAY and a != b and value > 0
        assert self.age[a] + t // DAY >= 0
        assert b in self.shops or self.age[b] + t // DAY >= 0
        self.rows.append((t, a, b, value, channel or self.channel(a),
                          city or self.home[a], kind or self.kind))
        self.busy[a].append(t)

    def history(self, i, stop, count, start=0):
        # Routine local purchases and an existing personal contact.
        friend = self.r.choice(self.contacts)
        for k, d in enumerate(sorted(self.r.sample(range(start, stop), count))):
            if k % 3 == 1:
                self.add(self.at(d), i, friend, self.amount(3000, 14000, 500),
                         "mobile", kind="ordinary")
            else:
                self.add(self.at(d), i, self.r.choice(self.local_shops(i)),
                         self.amount(1100, 16500, 10), "card", kind="ordinary")

    def mule_chain(self):
        r = self.r
        waves, hops = r.randint(2, 4), r.randint(3, 6)
        via = self.take(hops - 1)
        payers = self.take(r.randint(1, waves))
        ends = self.take(r.randint(1, 2))
        for k, d in enumerate(sorted(r.sample(range(29), waves))):
            route = [payers[k % len(payers)]] + via + [ends[k % len(ends)]]
            t, value = self.at(d, 0 if r.random() < .3 else 7, 20), self.amount(38000, 390000, 500)
            for a, b in zip(route, route[1:]):
                self.add(t, a, b, value)
                value = self.net(value)
                t += self.gap(2, r.choice([22, 54, 105]))

    def split_merge(self):
        r = self.r
        a, b = self.take(2)
        start = self.at(r.randrange(29), 5, 21)
        step = r.choice([7, 16, 38])
        for i in self.take(r.randint(5, 10)):
            value = self.amount(18000, 185000, 500)
            start += self.gap(1, step)
            self.add(start, a, i, value)
            self.add(start + self.gap(5, 210), i, b, self.net(value, .008, .105))

    def round_trip(self):
        r = self.r
        route = self.take(r.randint(3, 6))
        route.append(route[0])
        for k, day in enumerate(sorted(r.sample(range(26), r.randint(2, 4)))):
            d = day + k
            t, value = self.at(d, 6, 21), self.amount(24000, 270000)
            for a, b in zip(route, route[1:]):
                self.add(t, a, b, value)
                value = self.net(value, .001, .028)
                t += self.gap(8, 225)

    def structuring(self):
        r = self.r
        dest, = self.take(1)
        limit = r.choice([50000, 100000, 150000, 200000, 300000, 500000])
        first = r.randrange(25)
        width = r.uniform(.018, .089)
        for i in self.take(r.randint(2, 4)):
            for d in sorted(r.sample(range(first, first + 6), r.randint(3, 6))):
                discount = r.uniform(.002, width)
                unit = r.choice([1, 10, 100])
                self.add(self.at(d, 6, 24), i, dest, limit - max(1, round(limit * discount / unit)) * unit)

    def collection(self):
        r = self.r
        d = r.randrange(26)
        hub, = self.take(1)
        self.age[hub] = r.randint(0, 7) - d
        self.exclusive.add(hub)
        t, total = self.at(d, 7, 17), 0
        pace = r.choice([19, 52, 130])
        for i in self.take(r.randint(10, 20)):
            value = self.amount(4500, 49000, r.choice([100, 500]))
            t += self.gap(2, pace)
            total += value
            self.add(t, i, hub, value, r.choice(["mobile", "mobile", "web"]))
        exits = self.take(r.randint(2, 4))
        total = self.net(total, .01, .09)
        for k, i in enumerate(exits):
            left = len(exits) - k
            value = round(total / left * r.uniform(.6, 1.38)) if left > 1 else total
            t += self.gap(3, 82)
            self.add(t, hub, i, value)
            total -= value

    def takeover(self):
        r = self.r
        victim, = self.take(1)
        self.exclusive.add(victim)
        d = r.randint(17, 28)
        self.history(victim, d, r.randint(8, 14))
        exits = self.take(r.randint(3, 5))
        city, device = self.far(victim), r.choice(["web", "mobile"])
        t = self.at(d, *r.choice([(0, 5), (8, 20), (21, 24)]))
        for _ in range(r.randint(2, 4)):
            self.add(t, victim, exits[0], self.amount(100, 1900, 10), device, city)
            t += self.gap(1, 6)
        for k in range(r.randint(5, 10)):
            self.add(t, victim, exits[k % len(exits)], self.amount(32000, 189000), device, city)
            t += self.gap(1, r.choice([4, 12, 24]))

    def card_clone(self):
        r = self.r
        owner, = self.take(1)
        self.exclusive.add(owner)
        d = r.randint(11, 24)
        self.history(owner, d, r.randint(6, 10))
        city = self.far(owner)
        stores = self.local_shops(owner, city)
        for day in sorted(r.sample(range(d, d + 6), r.randint(2, 4))):
            t = self.at(day, 8, 20)
            # Only the distant card is cloned. The holder is still shopping at home.
            local = t + r.choice([-1, 1]) * self.gap(4, 32)
            self.add(local, owner, self.favorite[owner], self.amount(900, 13800, 10),
                     "card", kind="ordinary")
            r.shuffle(stores)
            for k in range(r.randint(2, 4)):
                self.add(t, owner, stores[k % len(stores)], self.amount(2100, 36500, 10), "card", city)
                t += self.gap(3, 25)

    def paired_scam(self):
        r = self.r
        broker, payee = self.take(2)
        fee = r.choice([1500, 2500, 4900, 7500, 9900])
        first = r.randrange(16)
        for i in self.take(r.randint(5, 10)):
            d = first + r.randrange(9)
            self.add(self.at(d), i, broker, fee, r.choice(["mobile", "web"]))
            self.add(self.at(d + r.randint(1, 5)), i, payee,
                     self.amount(45000, 245000, 1000))

    def dormant(self):
        r = self.r
        hub, = self.take(1)
        self.age[hub] = r.randint(800, 3900)
        self.exclusive.add(hub)
        self.history(hub, 4, r.randint(1, 2))
        t = self.at(r.randint(21, 28), 0, 17)
        total = 0
        for i in self.take(r.randint(2, 5)):
            value = self.amount(85000, 360000, 1000)
            self.add(t, i, hub, value)
            total += value
            t += self.gap(3, 66)
        targets = self.take(r.randint(6, 13))
        total = self.net(total, .01, .08)
        for k, i in enumerate(targets):
            left = len(targets) - k
            value = round(total / left * r.uniform(.74, 1.24)) if left > 1 else total
            self.add(t, hub, i, value)
            total -= value
            t += self.gap(1, 23)

    def double_charge(self):
        r = self.r
        sink, = self.take(1)
        start = r.randrange(21)
        for i in self.take(r.randint(7, 13)):
            t = self.at(start + r.randrange(10), 8, 22)
            value = r.randint(2300, 31999)
            self.add(t, i, self.favorite[i], value, "card", kind="ordinary")
            self.add(t + self.gap(2, 19), i, sink, value, "card")

    def pyramid(self):
        r = self.r
        fund, = self.take(1)
        first = r.randrange(9)
        capital = r.randint(7, 27) * 1000
        rate = r.randint(18, 55)
        payouts = []
        for wave, count in enumerate((r.randint(3, 5), r.randint(3, 5), r.randint(5, 8))):
            group = self.take(count)
            d = first + 7 * wave
            # Each new cohort finances the promised returns for the previous one.
            required = sum(x for _, x in payouts)
            capital = max(capital, math.ceil(1.1 * required / count / 1000) * 1000)
            for i in group:
                self.add(self.at(d + r.randrange(4)), i, fund, capital)
            for i, value in payouts:
                self.add(self.at(d + r.randint(4, 5)), fund, i, value)
            payouts = [(i, capital * (100 + rate) // 100) for i in group]

    def new_network(self):
        r = self.r
        d = r.randint(5, 28)
        sources = self.take(r.randint(2, 3))
        targets = self.take(r.randint(4, 8))
        start, base = self.at(d, 4, 19), self.amount(58000, 230000, 1000)
        for i in sources:
            self.exclusive.add(i)
            self.age[i] = r.randint(0, 4) - d
            t = start + self.gap(1, 85)
            r.shuffle(targets)
            for j in targets:
                self.add(t, i, j, round(base * r.uniform(.69, 1.29) / 100) * 100)
                t += self.gap(3, 44)

    def payroll(self):
        r = self.r
        firm, = self.take(1)
        self.exclusive.add(firm)
        d = r.choice([2, 3, 6, 7, 8, 9, 10, 24])
        t = self.at(d, 9, 16)
        method = r.choice(["web", "web", "mobile"])
        for i in self.take(r.randint(13, 19)):
            self.payday[i] = d
            self.add(t, firm, i, self.amount(135000, 485000, r.choice([1, 1000])), method)
            t += r.randint(2, 175)

    def gift(self):
        r = self.r
        organizer, = self.take(1)
        d = r.randrange(25)
        fee = r.choice([2000, 3000, 5000, 7000, 10000, 15000])
        total = 0
        for i in self.take(r.randint(6, 14), self.home[organizer]):
            value = r.choice([fee, fee, fee, fee, 2 * fee])
            total += value
            self.add(self.at(d + r.randrange(4)), i, organizer, value, "mobile")
        self.add(self.at(d + r.randint(4, 5)), organizer, self.favorite[organizer],
                 round(total * r.uniform(.86, 1.18) / 10) * 10, "card")

    def purchase(self):
        r = self.r
        for i in self.take(r.randint(2, 4)):
            seller, = self.take(1, self.home[i])
            d = r.randint(6, 29)
            self.history(i, d, r.randint(2, 5))
            self.add(self.at(d, 9, 19), i, seller, self.amount(600000, 4000000, 10000),
                     r.choice(["web", "mobile"]))

    def rent(self):
        r = self.r
        owner, = self.take(1)
        total = 0
        for i in self.take(r.randint(3, 6), self.home[owner]):
            value = self.amount(65000, 155000, 5000)
            self.add(self.at(r.randrange(7)), i, owner, value, "mobile")
            total += value
        self.add(self.at(r.randint(7, 10)), owner, self.shops[-1],
                 round(total * r.uniform(.55, .91)), r.choice(["web", "mobile"]))

    def seller(self):
        r = self.r
        vendor, supplier = self.take(2)
        first = r.randrange(11)
        for week in range(2):
            d = first + week * 7
            total = 0
            for i in self.take(r.randint(4, 8), self.home[vendor]):
                value = self.amount(2400, 28500, 100)
                self.add(self.at(d + r.randrange(6), 9, 21), i, vendor, value, r.choice(["mobile", "card"]))
                total += value
            self.add(self.at(d + 6), vendor, supplier, round(total * r.uniform(.54, .88) / 100) * 100)

    def family(self):
        r = self.r
        parent, helper, child = self.take(3)
        start = r.randrange(7)
        for k in range(r.randint(2, 4)):
            t = self.at(start + 7 * k, 8, 19)
            value = self.amount(10000, 45000, 1000)
            self.add(t, parent, helper, value, "mobile")
            self.add(t + self.gap(4, 150), helper, child, value - r.randint(0, 3) * 500, "mobile")

    def student(self):
        r = self.r
        i, = self.take(1)
        self.exclusive.add(i)
        away = self.far(i)
        # Weekdays at university, one or two long weekends at home.
        weekends = r.sample([4, 11, 18, 25], r.randint(1, 2))
        days = {w + offset for w in weekends for offset in (0, 1)}
        allowed = set(range(30)) - {w + offset for w in weekends for offset in (-1, 2)}
        days.update(r.sample(sorted(allowed - days), r.randint(6, 11)))
        for d in sorted(days):
            city = self.home[i] if any(d in (w, w+1) for w in weekends) else away
            self.add(self.at(d, 9, 21), i, r.choice(self.local_shops(i, city)),
                     self.amount(600, 9300, 10), "card", city)

    def trip(self):
        r = self.r
        i, = self.take(1)
        self.exclusive.add(i)
        city, start, length = self.far(i), r.randint(7, 15), r.randint(2, 6)
        self.history(i, start - 1, r.randint(3, 5))
        self.history(i, 30, r.randint(3, 6), start + length + 1)
        for d in range(start, start + length):
            for hour in r.sample([8, 12, 16], r.randint(1, 3)):
                self.add(self.at(d, hour, hour+4), i, r.choice(self.local_shops(i, city)),
                         self.amount(1200, 39500, 10), "card", city)

    def night_shift(self):
        r = self.r
        i, = self.take(1)
        self.exclusive.add(i)
        first = r.randint(0, 3)
        for d in range(first, 30, 4):
            for night in range(d, min(d + 2, 30)):
                if r.random() < .82:
                    self.add(self.at(night, 0, 6), i, self.favorite[i],
                             self.amount(750, 6800, 10), "card")
        if len(self.busy[i]) < 6:
            raise Retry
        self.history(i, 30, r.randint(2, 4))

    def taxi(self):
        r = self.r
        driver, = self.take(1)
        for i in self.take(r.randint(11, 21), self.home[driver]):
            self.add(self.at(r.randrange(30), 6, 24), i, driver,
                     self.amount(700, 4500, 50), "mobile")

    def instalments(self):
        r = self.r
        a, b = self.take(2)
        limit = r.choice([50000, 100000, 150000, 200000])
        first = r.randrange(25)
        count = r.randint(2, 4)
        for k in range(count + 1):
            value = limit if k < count else self.amount(10000, limit - 5000, 1000)
            self.add(self.at(first + k), a, b, value, "mobile")

    def normal_amount(self, i, ch):
        r = self.r
        factor = {"mobile": 1.08, "web": 1.17, "atm": 1.23, "card": .84}[ch]
        unit = {"mobile": r.choice([100, 500, 1000]), "web": r.choice([1, 10, 100]),
                "atm": 1000, "card": r.choice([1, 10, 50])}[ch]
        while True:
            value = 9250 * self.scale[i] * factor * r.lognormvariate(0, .73)
            if 550 <= value <= 62000:
                return max(1, round(value / unit)) * unit

    def background(self):
        r = self.r
        self.kind = "ordinary"
        senders = [i for i in self.people if i not in self.exclusive]
        # Repeated personal contacts, a favourite shop and a preferred weekday.
        circle, shop_day, shop_hour, weights = {}, {}, {}, []
        for i in senders:
            near = [j for j in senders if i != j and self.home[i] == self.home[j]]
            circle[i] = r.sample(near, min(len(near), 2))
            circle[i].append(r.choice([j for j in senders if j != i]))
            shop_day[i], shop_hour[i] = r.randrange(7), r.randint(9, 20)
            weights.append(min(12, r.lognormvariate(0, 1.05)))
        # Keep all accounts observable. A small group has many more transactions.
        schedule = [i for i in senders if not self.busy[i]]
        free = self.n - len(self.rows) - len(schedule)
        if free < 0:
            raise Retry
        schedule.extend(r.choices(senders, weights, k=free))
        r.shuffle(schedule)
        frequency = Counter(schedule)
        weekly = {}
        for i in senders:
            if frequency[i] >= 5 and r.random() < .63:
                weekly[i] = r.sample(list(range(shop_day[i], 30, 7)), r.randint(3, 4))

        for i in schedule:
            fixed_day = None
            if weekly.get(i):
                fixed_day = weekly[i].pop()
                dest, ch = self.favorite[i], "card"
            else:
                ch = r.choice([self.preferred[i], r.choices(CHANNELS, [51, 5, 34, 10])[0]])
                if ch == "card":
                    dest = r.choice([self.favorite[i], r.choice(self.local_shops(i))])
                elif ch == "web" and r.random() < .55:
                    dest = self.shops[-1]
                elif r.random() < .72:
                    dest = r.choices(circle[i], [5, 2, 2][:len(circle[i])])[0]
                else:
                    dest = r.choice(senders)
                    if dest == i:
                        dest = circle[i][0]
            for _ in range(100):
                if fixed_day is not None:
                    t = self.at(fixed_day, shop_hour[i]-1, shop_hour[i]+2)
                else:
                    d = self.payday[i] + r.randrange(3) if r.random() < .18 else r.randrange(30)
                    start, end = r.choices([(8, 22), (6, 8), (22, 24), (0, 6)],
                                          [90, 3, 5, 2])[0]
                    t = self.at(d, start, end)
                if all(abs(t - prev) > 1200 for prev in self.busy[i]):
                    break
            else:
                raise Retry
            self.add(t, i, dest, self.normal_amount(i, ch), ch)
        if not set(self.shops).issubset(row[2] for row in self.rows):
            raise Retry

    def build(self, scheme_count, trap_count):
        r = self.r
        schemes = r.sample(SCHEMES, scheme_count)
        traps = r.sample(TRAPS, trap_count)
        for name in schemes + traps:
            self.kind = name
            getattr(self, name)()
        positives = sum(row[-1] in SCHEMES for row in self.rows)
        if not .08 <= positives / self.n <= .13:
            raise Retry
        self.background()
        self.rows.sort(key=lambda row: row[0])
        # Recent openings among ordinary customers. Use the earlier of the
        # first credit and first debit, since either requires a live account.
        new_clients = set(r.sample(self.pool, min(len(self.pool), r.randint(3, 6))))
        for t, a, b, *_ in self.rows:
            for i in (a, b):
                if i in new_clients:
                    self.age[i] = r.randint(0, 8) - t // DAY
                    new_clients.remove(i)
            if not new_clients:
                break

    def records(self):
        for seq, (t, a, b, value, channel, city, kind) in enumerate(self.rows, 1):
            tx = f"T{seq:06d}"
            stamp = (START + timedelta(seconds=t)).strftime("%Y-%m-%d %H:%M:%S")
            yield ([tx, stamp, self.ids[a], self.ids[b], str(value), channel, city,
                    str(self.age[a] + t // DAY)], [tx, str(int(kind in SCHEMES)), kind])


def generate(seed):
    r = random.Random(seed)
    size = r.randint(966, 1034)
    people = r.randint(184, 196)
    merchants = r.choice([14, 14, 15])
    counts = r.choices(range(5, 10), [1, 2, 3, 2, 1], k=2)
    for _ in range(500):
        month = Month(r, size, people, merchants)
        try:
            month.build(*counts)
        except Retry:
            continue
        return month
    raise RuntimeError(f"Could not fit stories for seed {seed}")


def write_month(month, data_path, key_path):
    with data_path.open("w", encoding="utf-8", newline="") as data, \
            key_path.open("w", encoding="utf-8", newline="") as labels:
        body, key = csv.writer(data), csv.writer(labels)
        body.writerow(HEADER)
        key.writerow(KEY)
        for row, label in month.records():
            body.writerow(row)
            key.writerow(label)


def check(condition, message):
    if not condition:
        raise ValueError(message)


def audit(month, data_path, key_path):
    def read(path, header):
        with path.open(encoding="utf-8", newline="") as src:
            reader = csv.reader(src)
            check(next(reader) == header, f"{path}: incorrect header")
            rows = list(reader)
            check(len(rows) == month.n and all(len(x) == len(header) for x in rows),
                  f"{path}: incorrect dimensions")
            return rows

    data, labels = read(data_path, HEADER), read(key_path, KEY)
    ids = [row[0] for row in data]
    check(len(set(ids)) == len(ids) and ids == [f"T{i:06d}" for i in range(1, len(ids)+1)],
          f"{data_path}: non-unique or non-sequential ids")
    check(ids == [row[0] for row in labels], f"{key_path}: label coverage")
    senders, receivers, openings = set(), set(), {}
    counts, amounts = Counter(), []
    previous = START
    positives = 0
    for row, label, expected in zip(data, labels, month.records()):
        tx, stamp, a, b, amount, channel, city, age = row
        _, flag, kind = label
        where = f"{data_path} {tx}"
        check((row, label) == expected, f"{where}: round-trip mismatch")
        dt = datetime.strptime(stamp, "%Y-%m-%d %H:%M:%S")
        check(previous <= dt < START + timedelta(days=30), f"{where}: time order or month")
        previous = dt
        check(a != b and amount.isdigit() and int(amount) > 0, f"{where}: endpoints or amount")
        check(channel in CHANNELS and city in CITIES, f"{where}: channel or city")
        check(age.isdigit(), f"{where}: age")
        opened = dt.date() - timedelta(days=int(age))
        check(openings.setdefault(a, opened) == opened, f"{where}: inconsistent account age")
        check(kind in SCHEMES + TRAPS + ("ordinary",) and flag == str(int(kind in SCHEMES)),
              f"{where}: label or kind")
        senders.add(a)
        receivers.add(b)
        counts[kind] += 1
        positives += int(flag)
        if kind == "ordinary":
            amounts.append(int(amount))
    for tx, stamp, _, b, *_ in data:
        check(b not in openings or openings[b].isoformat() <= stamp[:10],
              f"{data_path} {tx}: payment before opening")
    check(senders | receivers == set(month.ids) and len(receivers - senders) == len(month.shops),
          f"{data_path}: account coverage")
    check(.08 <= positives / len(data) <= .13, f"{data_path}: share")
    for group in (SCHEMES, TRAPS):
        check(5 <= len(set(group) & counts.keys()) <= 9, f"{data_path}: kinds per file")
    return counts, amounts, positives / len(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first_seed", type=int)
    parser.add_argument("count", type=int)
    parser.add_argument("out_dir", type=Path)
    args = parser.parse_args()
    if args.count < 1:
        parser.error("count must be positive")
    args.out_dir.mkdir(exist_ok=True, parents=True)
    files, rows, amounts, shares, sizes = Counter(), Counter(), [], [], []
    for seed in range(args.first_seed, args.first_seed + args.count):
        month = generate(seed)
        data = args.out_dir / f"exam-{seed}.csv"
        labels = args.out_dir / f"exam-{seed}-labels.csv"
        write_month(month, data, labels)
        counts, values, share = audit(month, data, labels)
        files.update(counts.keys())
        rows.update(counts)
        amounts.extend(values)
        shares.append(share)
        sizes.append(month.n)
    print(f"{'kind':<18}  label   files      rows")
    for kind in SCHEMES + TRAPS + ("ordinary",):
        print(f"{kind:<18}  {int(kind in SCHEMES):>5}   {files[kind]:>5}  {rows[kind]:>8}")
    total = sum(sizes)
    hits = sum(rows[kind] for kind in SCHEMES)
    print(f"Verified {args.count} pairs, {total} rows ({min(sizes)}..{max(sizes)} per file)")
    print(f"Label 1: {hits}/{total} = {hits/total:.2%}, range {min(shares):.2%}..{max(shares):.2%}")
    amounts.sort()
    print("Ordinary KZT:", ", ".join(f"p{q}={amounts[math.ceil(len(amounts)*q/100)-1]}"
                                     for q in (50, 90, 99)))


if __name__ == "__main__":
    main()
