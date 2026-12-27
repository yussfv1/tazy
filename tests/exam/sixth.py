"""Синтетические переводы за 1–30 октября 2026 года. Все суммы в тенге."""
import argparse
import csv
import random
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from pathlib import Path

START = datetime(2026, 10, 1)
DAY = 86400
CITIES = "Актобе Алматы Астана Шымкент Караганда Атырау Уральск".split()
CHANNELS = ("mobile", "atm", "card", "web")
FIELDS = "transaction_id timestamp sender_account receiver_account amount channel city sender_account_age_days".split()
LABELS = ["transaction_id", "label", "kind"]
PEOPLE = range(191)
STORES = range(191, 205)


def at(day, hour=0):
    return (day - 1) * DAY + hour * 3600


def rounded(value, step=100):
    return max(step, round(value / step) * step)


# Each option describes a complete case. Choose whole cases before drawing any
# transfers, so the monthly volume never requires cutting a money trail short.
def options(a, b, size):
    return [(x, y, size(x, y)) for x in a for y in b]


SCHEMES = {
    "carousel": options(range(3, 7), range(2, 5), lambda n, k: n*k),
    "split_merge": options(range(3, 7), (1, 2), lambda n, k: 2*n*k),
    "task_scam": options(range(2, 6), (1, 2), lambda n, k: n*(2*k+2)),
    "security_call": options(range(2, 6), range(3, 6), lambda n, k: n*k),
    "cloned_cards": options(range(2, 6), range(3, 6), lambda n, k: n*k),
    "shadow_exchange": options(range(4, 12), (0,), lambda n, k: 2*n),
    "casino": options(range(3, 8), range(2, 5), lambda n, k: n*k+1+(n+1)//2),
    "false_investment": options(range(5, 11), range(2, 5), lambda n, k: n+3*k),
    "structuring": options(range(2, 5), range(3, 6), lambda n, k: n*k),
    "mule_chains": options(range(2, 5), range(3, 7), lambda n, k: n*k),
    "loan_broker": options(range(3, 8), (0,), lambda n, k: 3*n),
    "dormant_takeover": options(range(2, 6), range(3, 6), lambda n, k: n*k),
}
TRAPS = ("payroll", "toi", "car_sale", "rent", "school", "repairs", "parents",
         "shift_worker", "taxi", "shop_supplier", "installments", "trip", "night_shift")
WEIGHTS = (5, 3, 6, 2, 2, 1, 3, 2, 2, 3, 2, 2, 2)


def case_plan(r, names):
    # Count ways of completing each remaining row budget. Sampling by these
    # counts gives every feasible combination at a given size the same chance.
    ways = [Counter({0: 1})]
    for name in reversed(names):
        counts = Counter()
        for _, _, size in SCHEMES[name]:
            for rest, count in ways[-1].items():
                counts[size+rest] += count
        ways.append(counts)
    target = r.randint(83, 127)
    budget = min((x for x in ways.pop() if 83 <= x <= 127), key=lambda x: abs(x-target))
    for name in names:
        choices = SCHEMES[name]
        rest = ways.pop()
        params = r.choices(choices, [rest[budget-size] for _, _, size in choices])[0]
        budget -= params[-1]
        yield name, params
    assert budget == 0


class Month:
    def __init__(self, seed):
        r = self.r = random.Random(seed)
        self.total = r.randint(985, 1015)
        self.rows = []
        self.pool = list(PEOPLE)
        r.shuffle(self.pool)
        prefix = r.choice(("KZ", "AC", "Q", "B", "K"))
        self.ids = [prefix + str(i) for i in r.sample(range(100000, 1000000), 205)]
        self.city = r.choices(CITIES, (12, 25, 21, 14, 11, 9, 8), k=191) + CITIES*2
        self.age = [r.randint(1, 3650) for _ in PEOPLE]
        self.activity = [min(9, r.lognormvariate(0, 1)) for _ in PEOPLE]
        self.busy = defaultdict(set)
        self.quiet = set()
        self.kind = "ordinary"

    def person(self, city=None, quiet=False):
        i = self.pool.pop()
        if city:
            self.city[i] = city
        if quiet:
            self.quiet.add(i)
        return i

    def group(self, n, city=None, quiet=False):
        return [self.person(city, quiet) for _ in range(n)]

    def lengths(self, n, average):
        # Paired deviations keep the case total while varying individual paths.
        sizes = [average]*n
        for i in range(0, n-1, 2):
            if self.r.random() < .72:
                sizes[i] -= 1
                sizes[i+1] += 1
        self.r.shuffle(sizes)
        return sizes

    def store(self, city):
        return self.r.choice([i for i in STORES if self.city[i] == city])

    def moment(self, day, start=8, end=22):
        return self.r.randrange(at(day, start), at(day, end))

    def remote(self):
        return self.r.choice(("mobile", "mobile", "mobile", "web"))

    def pay(self, t, a, b, amount, channel=None, city=None, kind=None):
        assert 0 <= t < 30*DAY and a != b and amount > 0 and isinstance(amount, int)
        day = t//DAY
        assert self.age[a]+day >= 0 and (b in STORES or self.age[b]+day >= 0)
        self.rows.append((t, a, b, amount, channel or self.remote(), city or self.city[a],
                          kind or self.kind))
        self.busy[a].add(day+1)
        self.busy[b].add(day+1)

    def case(self, name, *args):
        self.kind = name
        getattr(self, name)(*args)
        self.kind = "ordinary"

    def build(self):
        r = self.r
        names = r.sample(list(SCHEMES), r.randint(5, 9))
        for name, (n, k, size) in case_plan(r, names):
            before = len(self.rows)
            self.case(name, n, k)
            assert sum(row[-1] == name for row in self.rows[before:]) == size
        order = sorted(TRAPS, key=lambda x: r.expovariate(WEIGHTS[TRAPS.index(x)]))
        for name in order[:r.randint(5, 9)]:
            self.case(name)
        self.background()
        self.rows.sort(key=lambda row: row[0])

    def carousel(self, n, laps):
        r = self.r
        ring = self.group(n, quiet=True)
        t = self.moment(r.randint(2, 23), 6, 23)
        value = r.randrange(150, 1601)*1000
        for _ in range(laps):
            for a, b in zip(ring, ring[1:]+ring[:1]):
                self.pay(t, a, b, value)
                value -= rounded(value*r.uniform(.001, .019), 10)
                t += r.randint(80, 5100)
            t += r.randint(1200, 42000)

    def split_merge(self, n, waves):
        r = self.r
        source, sink = self.group(2, quiet=True)
        middle = self.group(n, quiet=True)
        day = r.randint(2, 21)
        for _ in range(waves):
            base = self.moment(day, 7, 21)
            for m in middle:
                t = base+r.randint(10, 2900)
                value = r.randrange(40, 451)*1000
                self.pay(t, source, m, value)
                self.pay(t+r.randint(130, 9600), m, sink, rounded(value*r.uniform(.936, .998)))
            day += r.randint(1, 7)

    def task_scam(self, n, rounds):
        r = self.r
        hub, second, last = self.group(3, quiet=True)
        day = r.randint(2, 20)
        for a in self.group(n):
            t = self.moment(day+r.randint(0, 6), 9, 19)
            value = r.randint(10, 50)*100
            for _ in range(rounds):
                self.pay(t, a, hub, value, "mobile")
                t += r.randint(100, 3300)
                self.pay(t, hub, a, rounded(value*r.uniform(1.08, 1.4), 10))
                value = rounded(value*r.uniform(2, 4))
                t += r.randint(600, 23000)
            self.pay(t, a, second, value*3, "mobile")
            self.pay(t+r.randint(700, 46000), a, last, value*r.randint(5, 12))

    def security_call(self, n, steps):
        r = self.r
        targets = self.group(steps, quiet=True)
        day = r.randint(1, 22)
        for a in self.group(n):
            t = self.moment(day+r.randint(0, 6), 9, 21)
            value = r.randrange(15, 76)*1000
            for b in targets:
                self.pay(t, a, b, value, r.choice(("mobile", "mobile", "atm")))
                value = rounded(value*r.uniform(1.32, 2.25), 1000)
                t += r.randint(95, 2450)

    def cloned_cards(self, n, steps):
        r = self.r
        home, away = r.choice([("Уральск", "Алматы"), ("Астана", "Атырау"),
                               ("Шымкент", "Актобе"), ("Алматы", "Астана")])
        targets = self.group(2, away, True)
        day = r.randint(4, 24)
        for a, count in zip(self.group(n, home), self.lengths(n, steps)):
            t = self.moment(day+r.randint(0, 5), 10, 20)
            self.pay(t, a, self.store(home), self.usual(), "card", kind="ordinary")
            t += r.randint(120, 1300)
            for j in range(count):
                value = r.randrange(200, 1800) if j == 0 else r.randrange(80, 950)*100
                self.pay(t, a, targets[j % 2], value, "card", away)
                t += r.randint(40, 650)
            self.pay(t+r.randint(180, 1500), a, self.store(home), self.usual(), "card",
                     kind="ordinary")

    def shadow_exchange(self, n, unused):
        r = self.r
        buy, sell = self.group(2, quiet=True)
        factor = r.uniform(.941, .988)
        for a in self.group(n):
            t = self.moment(r.randint(2, 29), 8, 23)
            value = r.randint(45, 800)*1000
            self.pay(t, a, buy, value)
            self.pay(t+r.randint(150, 10500), sell, a, rounded(value*factor, 10))

    def casino(self, n, bets):
        r = self.r
        cashier, prize = self.group(2, quiet=True)
        players = self.group(n)
        t = self.moment(r.randint(1, 28), 19, 24)
        unit = r.choice((1000, 2000, 2500, 5000, 10000))
        pot, end = 0, t
        for a, count in zip(players, self.lengths(n, bets)):
            tick = t+r.randint(0, 5300)
            for _ in range(count):
                value = unit*r.choice((1, 1, 2, 3, 5))
                self.pay(tick, a, cashier, value, r.choice(("card", "mobile")))
                pot += value
                tick += r.randint(80, 2400)
            end = max(end, tick)
        pot = rounded(pot*r.uniform(.72, .94), 10)
        self.pay(end, cashier, prize, pot)
        winners = r.sample(players, (n+1)//2)
        for i, a in enumerate(winners):
            count = len(winners)-i
            value = pot if count == 1 else rounded(pot*r.uniform(.5, 1.4)/count, 10)
            self.pay(end+r.randint(80, 5400), prize, a, value)
            pot -= value

    def false_investment(self, n, early):
        r = self.r
        fund = self.person(quiet=True)
        clients = self.group(n)
        rate = r.uniform(.13, .29)
        period = r.randint(4, 8)
        day = r.randint(1, 7)
        for i, a in enumerate(clients):
            value = r.randint(10, 95)*5000
            if i >= early:
                self.pay(self.moment(day+r.randint(2, 2*period), 8, 23), a, fund, value)
                continue
            d = day+r.randint(0, 1)
            self.pay(self.moment(d), a, fund, value)
            for j in (1, 2):
                self.pay(self.moment(d+j*period), fund, a, rounded(rate*value))
            self.pay(self.moment(d+2*period+r.randint(1, 5)), a, fund, value*r.randint(2, 5))

    def structuring(self, n, repeats):
        r = self.r
        a = self.person(quiet=True)
        recipients = self.group(n, quiet=True)
        ceiling = r.choice((50000, 100000, 200000, 300000, 500000))
        day = r.randint(2, 23)
        for b in recipients:
            t = self.moment(day, 7, 20)
            for _ in range(repeats):
                value = ceiling-rounded(ceiling*r.uniform(.001, .046), r.choice((10, 100)))
                self.pay(t, a, b, value, r.choice(("mobile", "web", "atm")))
                t += r.randint(180, 6900)
            day += r.randint(1, 2)

    def mule_chains(self, n, hops):
        r = self.r
        end = self.person(quiet=True)
        base = r.randint(1, 22)
        for length in self.lengths(n, hops):
            chain = [self.person()]+self.group(length-1, quiet=True)+[end]
            t = self.moment(base+r.randint(0, 5), 7, 22)
            amount = r.randrange(80, 951)*1000
            for a, b in zip(chain, chain[1:]):
                self.pay(t, a, b, amount)
                amount = rounded(amount*r.uniform(.953, .998), 10)
                t += r.choice((r.randint(90, 3400), r.randint(3600, 17500)))

    def loan_broker(self, n, unused):
        r = self.r
        lender, broker, sink = self.group(3, quiet=True)
        rate = r.uniform(.045, .19)
        base = r.randint(2, 22)
        for a in self.group(n, quiet=True):
            day = base+r.randint(0, 6)
            self.age[a] = r.randint(0, 6)-(day-1)
            t = self.moment(day, 8, 18)
            loan = r.randint(10, 80)*10000
            cut = rounded(loan*rate)
            self.pay(t, lender, a, loan, "web")
            self.pay(t+r.randint(90, 3600), a, broker, cut)
            self.pay(t+r.randint(3700, 17500), a, sink, loan-cut)

    def dormant_takeover(self, n, steps):
        r = self.r
        x, y = self.group(2, quiet=True)
        base = r.randint(21, 26)
        for a, count in zip(self.group(n, quiet=True), self.lengths(n, steps)):
            self.age[a] = r.randint(370, 3300)
            for d in sorted(r.sample(range(1, 9), r.randint(3, 6))):
                self.pay(self.moment(d), a, self.store(self.city[a]), r.randint(8, 90)*100,
                         "card", kind="ordinary")
            start = r.choice((0, 5, 13, 21))
            t = self.moment(base+r.randint(0, 3), start, start+2)
            channel = r.choice(("web", "mobile"))
            self.pay(t, a, x, r.randint(50, 850), channel)
            for j in range(count-1):
                t += r.randint(55, 1100)
                self.pay(t, a, (y, x)[j % 2], r.randint(55, 370)*1000, channel)

    def payroll(self):
        r = self.r
        city = r.choice(CITIES)
        employer = self.person(city, True)
        t = self.moment(r.randint(2, 10), 9, 17)
        for employee in self.group(16, city):
            self.pay(t, employer, employee, r.randrange(155, 621)*1000, "web")
            t += r.randint(1, 105)

    def toi(self):
        r = self.r
        host = self.person()
        day = r.choice((3, 10, 17, 24))
        for a in self.group(r.randint(6, 13)):
            t = self.moment(day+r.choice((-1, 0, 0, 0, 1)), 12, 24)
            self.pay(t, a, host, r.choice((10000, 15000, 20000, 30000, 50000, 100000)), "mobile")

    def car_sale(self):
        r = self.r
        for _ in range(r.randint(1, 3)):
            city = r.choice(CITIES)
            a, b = self.group(2, city)
            day = r.randint(4, 29)
            if r.random() < .68:
                self.pay(self.moment(day-r.randint(1, 3)), a, b, r.randint(2, 10)*10000)
            self.pay(self.moment(day, 9, 19), a, b, r.randint(12, 80)*50000)

    def rent(self):
        r = self.r
        city = r.choice(CITIES)
        owner = self.person(city)
        total = 0
        for a in self.group(r.randint(2, 6), city):
            rent = r.randint(16, 56)*5000
            self.pay(self.moment(r.randint(1, 7)), a, owner, rent)
            total += rent
        self.pay(self.moment(r.randint(8, 11)), owner, self.store(city),
                 rounded(total*r.uniform(.54, .91), 1), "web")

    def collection(self, school):
        r = self.r
        city = r.choice(CITIES)
        head = self.person(city)
        unit = r.choice((1500, 2000, 3000, 5000) if school else (7000, 10000, 12000, 15000))
        start = r.randint(2, 17)
        total = 0
        for a in self.group(r.randint(5, 11), city):
            value = unit*(2 if school and r.random() < .15 else 1)
            self.pay(self.moment(start+r.randint(0, 6)), a, head, value, "mobile")
            total += value
        due = start+r.randint(7, 10)
        if school:
            shop = self.store(city)
            value = rounded(total*r.uniform(.35, .65), 10)
            self.pay(self.moment(due), head, shop, value, "card")
            self.pay(self.moment(due+2), head, shop, total-value, "card")
        else:
            self.pay(self.moment(due), head, self.person(city), total)

    def school(self):
        self.collection(True)

    def repairs(self):
        self.collection(False)

    def parents(self):
        r = self.r
        child, parent, relative = self.group(3)
        self.city[relative] = self.city[parent]
        base = r.randint(1, 6)
        for d in (base, base+r.randint(12, 19)):
            t = self.moment(d)
            value = r.randint(5, 30)*5000
            self.pay(t, child, parent, value, "mobile")
            self.pay(t+r.randint(120, 10800), parent, relative, rounded(value*r.uniform(.6, 1), 1000))

    def travel(self, shift):
        r = self.r
        home = r.choice(CITIES)
        away = r.choice([c for c in (["Атырау", "Актобе", "Уральск"] if shift else CITIES)
                         if c != home])
        worker = self.person(home)
        length = 14 if shift else r.randint(2, 6)
        start = r.randint(4, 28-length)
        self.busy[worker].update(range(start-1, start+length+2))
        for d in (start-2, start+length+1):
            self.pay(self.moment(d), worker, self.store(home), self.usual(), "card")
        for d in range(start, start+length):
            if shift and r.random() < .45 and d not in (start, start+length-1):
                continue
            for _ in range(1 if shift else r.randint(1, 3)):
                t = self.moment(d, 0, 6) if shift and r.random() < .6 else self.moment(d)
                self.pay(t, worker, self.store(away), self.usual(), "card", away)
        if shift:
            self.pay(self.moment(start+length-1, 17, 21), worker, self.person(home),
                     r.randint(8, 35)*10000, "mobile", away)

    def shift_worker(self):
        self.travel(True)

    def trip(self):
        self.travel(False)

    def taxi(self):
        r = self.r
        city = r.choice(CITIES)
        driver = self.person(city)
        day = r.randint(1, 28)
        t = self.moment(day, 6, 13)
        for a in self.group(r.randint(6, 12), city):
            self.pay(t, a, driver, r.randint(12, 90)*50, "mobile")
            t += r.randint(760, 3100)
        self.pay(t, driver, self.store(city), r.randint(4, 10)*1000, "card")

    def shop_supplier(self):
        r = self.r
        city = r.choice(CITIES)
        shop, supplier = self.group(2, city)
        clients = self.group(r.randint(6, 10), city)
        day = r.randint(2, 22)
        for d, customers in ((day, clients[::2]), (day+r.randint(2, 6), clients[1::2])):
            total = 0
            for a in customers:
                value = r.randrange(25, 520)*100
                self.pay(self.moment(d, 9, 18), a, shop, value, r.choice(("mobile", "card")))
                total += value
            self.pay(self.moment(d, 18, 21), shop, supplier, rounded(total*r.uniform(.62, .96)))

    def installments(self):
        r = self.r
        a = self.person()
        b = self.store(self.city[a])
        day = r.randint(1, 8)
        value = r.randint(8, 75)*1000
        self.pay(self.moment(day), a, b, value*r.randint(2, 5), "card")
        for i in (1, 2, 3):
            self.pay(self.moment(day+7*i), a, b, value, "mobile")

    def night_shift(self):
        r = self.r
        a = self.person()
        shop = self.store(self.city[a])
        for d in sorted(r.sample(range(1, 31), r.randint(5, 11))):
            self.pay(self.moment(d, 0, 6), a, shop, r.randint(7, 80)*100, "card")

    def usual(self):
        r = self.r
        while True:
            amount = r.lognormvariate(9.135, .805)
            if 450 <= amount <= 58000:
                return rounded(amount, r.choice((10, 50, 100, 100, 500, 1000)))

    def background(self):
        r = self.r
        active = [a for a in PEOPLE if a not in self.quiet]
        free = {a: [d for d in range(1, 31) if self.age[a]+d-1 >= 0 and d not in self.busy[a]]
                for a in PEOPLE}
        family = {}
        for a in active:
            peers = [b for b in active if a != b]
            local = [b for b in peers if self.city[a] == self.city[b]]
            family[a] = r.choice(local if local and r.random() < .65 else peers)
        # Give every retail outlet and every account a presence. Sparse wallets
        # have at most one unrelated purchase. Dormant histories stay intact.
        sent = {row[1] for row in self.rows}
        for b in STORES:
            a = r.choice([a for a in active if self.city[a] == self.city[b]] or active)
            if self.city[a] == self.city[b]:
                self.pay(self.moment(r.choice(free[a])), a, b, self.usual(), "card")
            else:
                self.pay(self.moment(r.choice(free[a])), a, b, self.usual(), "web")
            sent.add(a)
        for a in PEOPLE:
            if a not in sent:
                self.pay(self.moment(r.choice(free[a])), a, self.store(self.city[a]), self.usual(), "card")

        # Some households shop on the same weekday or send money home on payday.
        for a in active:
            if self.activity[a] < .85:
                continue
            if r.random() < .46:
                store = self.store(self.city[a])
                weekday = r.choice((1, 2, 3, 3, 4, 4, 5, 6, 7))
                hour = r.choice((9, 12, 16, 18, 19))
                for d in range(weekday, 31, 7):
                    if d in free[a] and r.random() < .93:
                        self.pay(self.moment(d, hour, hour+3), a, store, self.usual(), "card")
            if r.random() < .55:
                payday = r.choice((3, 5, 7, 10, 12))
                value = self.usual()
                for d in (payday, payday+15):
                    if d in free[a]:
                        self.pay(self.moment(d), a, family[a], value, "mobile")
        weights = [self.activity[a] for a in active]
        while len(self.rows) < self.total:
            a = r.choices(active, weights)[0]
            day = r.choice(free[a])
            p = r.random()
            if p < .45:
                b = self.store(self.city[a])
                channel = r.choice(("card", "card", "mobile", "web"))
            else:
                b = family[a] if p < .78 else r.choice(active)
                if b == a or day not in free[b]:
                    continue
                channel = r.choice(("mobile", "mobile", "mobile", "mobile", "atm", "web"))
            hour = r.choices((0, 6, 8, 12, 17, 22), (.013, .037, .22, .28, .39, .06))[0]
            end = {0: 6, 6: 8, 8: 12, 12: 17, 17: 22, 22: 24}[hour]
            self.pay(self.moment(day, hour, end), a, b, self.usual(), channel)
        assert len(self.rows) == self.total

    def write(self, data, labels):
        with data.open("w", encoding="utf-8", newline="") as f, labels.open(
                "w", encoding="utf-8", newline="") as g:
            money, key = csv.writer(f), csv.writer(g)
            money.writerow(FIELDS)
            key.writerow(LABELS)
            for i, (t, a, b, amount, channel, city, kind) in enumerate(self.rows, 1):
                tid = f"T{i:06d}"
                money.writerow((tid, START+timedelta(seconds=t), self.ids[a], self.ids[b],
                                amount, channel, city, self.age[a]+t//DAY))
                key.writerow((tid, int(kind in SCHEMES), kind))


def verify(data, labels):
    """Read both exports back independently, then match all IDs."""
    with data.open(encoding="utf-8", newline="") as f:
        reader = csv.reader(f)
        assert next(reader) == FIELDS
        rows = list(reader)
    with labels.open(encoding="utf-8", newline="") as f:
        reader = csv.reader(f)
        assert next(reader) == LABELS
        keys = list(reader)
    assert 985 <= len(rows) <= 1015 and len(rows) == len(keys)
    seen, accounts, days = set(), set(), set()
    opened = {}
    last = START
    for i, (tid, ts, a, b, amount, channel, city, age) in enumerate(rows, 1):
        assert tid == f"T{i:06d}" and tid not in seen
        seen.add(tid)
        time = datetime.fromisoformat(ts)
        assert str(time) == ts and last <= time < START+timedelta(days=30)
        last = time
        days.add(time.day)
        assert a != b and amount.isdecimal() and int(amount) > 0
        assert channel in CHANNELS and city in CITIES and age.isdecimal()
        accounts.update((a, b))
        origin = time.day-int(age)
        assert opened.setdefault(a, origin) == origin
    assert len(accounts) == 205 and len(opened) == 191 and len(days) == 30
    assert len({a[:-6] for a in accounts}) == 1 and all(a[-6:].isdigit() for a in accounts)
    for _, ts, _, b, *_ in rows:
        assert opened.get(b, 0) <= int(ts[8:10])
    counts = Counter()
    for tid, label, kind in keys:
        assert tid in seen and (kind in SCHEMES or kind in TRAPS or kind == "ordinary")
        seen.remove(tid)
        assert label == str(int(kind in SCHEMES))
        counts[kind] += 1
    assert not seen
    assert 5 <= len(counts.keys() & SCHEMES.keys()) <= 9
    assert 5 <= len(counts.keys() & set(TRAPS)) <= 9
    share = sum(counts[k] for k in SCHEMES)/len(rows)
    assert .08 <= share <= .13, (data, share)
    return counts, share


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first_seed", type=int)
    parser.add_argument("count", type=int)
    parser.add_argument("out_dir", type=Path)
    args = parser.parse_args()
    if args.count < 1:
        parser.error("count must be positive")
    args.out_dir.mkdir(parents=True, exist_ok=True)
    files, totals, shares = Counter(), Counter(), []
    for seed in range(args.first_seed, args.first_seed+args.count):
        month = Month(seed)
        month.build()
        data = args.out_dir / f"exam-{seed}.csv"
        labels = args.out_dir / f"exam-{seed}-labels.csv"
        month.write(data, labels)
        counts, share = verify(data, labels)
        totals.update(counts)
        files.update(counts.keys())
        shares.append(share)
    print(f"Verified {args.count} pairs, {sum(totals.values())} transfers, "
          f"label 1 per file {min(shares):.2%}–{max(shares):.2%}")
    print(f"{'kind':<21} label  files   rows")
    for name in (*sorted(SCHEMES), *sorted(TRAPS), "ordinary"):
        if totals[name]:
            print(f"{name:<21} {int(name in SCHEMES):>5} {files[name]:>6} {totals[name]:>6}")


if __name__ == "__main__":
    main()
