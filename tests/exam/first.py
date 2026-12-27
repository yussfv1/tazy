"""Generate one month of synthetic transfers per seed and audit the saved CSVs."""
import argparse
import csv
import random
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path

FIELDS = ("transaction_id", "timestamp", "sender_account", "receiver_account",
          "amount", "channel", "city", "sender_account_age_days")
LABELS = ("transaction_id", "label", "kind")
CITIES = ("Актобе", "Алматы", "Астана", "Шымкент", "Караганда", "Атырау", "Уральск")
CHANNELS = ("mobile", "atm", "card", "web")
DAY, HOUR, MIN = 86400, 3600, 60
STAMP = "%Y-%m-%d %H:%M:%S"
ROWS = 1000


# Each layout describes a complete episode. The last function counts all its legs.
SCHEMES = {
    "mule_chain":    (((2, 5), (2, 4)), lambda waves, m: waves * (m + 1)),
    "split_merge":   (((4, 11),), lambda n: 2 * n),
    "ring":          (((3, 6), (2, 4)), lambda n, laps: n * laps),
    "structuring":   (((7, 19),), lambda n: n),
    "cloned_cards":  (((3, 6), (2, 4)), lambda n, uses: n * uses),
    "takeover":      (((2, 5), (1, 3)), lambda n, drains: n * (2 + drains)),
    "scam_pool":     (((8, 20), (3, 6)), lambda n, batch: n + (n + batch - 1) // batch),
    "dormant":       (((2, 4), (5, 14)), lambda ins, outs: ins + outs),
    "bait_payments": (((4, 9),), lambda n: 2 * n + 1),
    "coordinated":   (((3, 6), (3, 5)), lambda n, m: n * m),
}
TRAPS = ("payroll", "gift", "vehicle", "rent", "seller", "family",
         "trip", "night_shift", "taxi", "installments")


def episodes(rng):
    # Select whole stories before creating any transfers. Never truncate a story.
    kinds = rng.sample(list(SCHEMES), rng.randint(5, 9))
    target = rng.randint(82, 128)
    best = None
    for _ in range(160):
        plan, total = {}, 0
        for kind in kinds:
            bounds, size = SCHEMES[kind]
            args = tuple(rng.randint(a, b) for a, b in bounds)
            plan[kind] = args
            total += size(*args)
        if 80 <= total <= 130 and (best is None or abs(total - target) < best[0]):
            best = abs(total - target), plan
            if best[0] <= 3:
                break
    if best is not None:
        return best[1]

    # Even the five smallest maxima exceed 80. Growing a single parameter
    # from the minima adds at most six legs, so the first crossing fits.
    plan = {k: [a for a, _ in SCHEMES[k][0]] for k in kinds}
    steps = [(k, i) for k in kinds for i, (a, b) in enumerate(SCHEMES[k][0])
             for _ in range(b - a)]
    rng.shuffle(steps)
    for k, i in steps:
        plan[k][i] += 1
        if sum(SCHEMES[name][1](*args) for name, args in plan.items()) >= 80:
            break
    return plan


class Month:
    def __init__(self, seed):
        r = self.r = random.Random(seed)
        self.num, self.pick = r.randint, r.choice
        self.start = datetime(self.num(2022, 2026), self.pick((4, 6, 9, 11)), 1)
        ids = [f"A{i:04d}" for i in range(1, 206)]
        r.shuffle(ids)
        self.shops, self.people = ids[:14], ids[14:]
        self.free = self.people.copy()
        self.home = dict(zip(self.people, r.choices(CITIES, (12, 28, 20, 14, 11, 8, 7), k=191)))
        self.age = {p: self.num(1, 70) if r.random() < .09 else self.num(71, 4200)
                    for p in self.people}
        self.scale = {p: r.uniform(.79, 1.21) for p in self.people}
        self.preferred = {p: self.pick(("mobile", "mobile", "mobile", "card", "web", "atm"))
                          for p in self.people}
        self.local_shops = {city: r.sample(self.shops, 4) for city in CITIES}
        self.quiet = set()
        self.away = {}
        self.history = {}
        self.rows = []
        self.kind = "ordinary"

    def person(self, city=None, *, quiet=False, fresh=None, history=None):
        p = self.free.pop()
        if city:
            self.home[p] = city
        if quiet or fresh is not None:
            self.quiet.add(p)
        if fresh is not None:
            self.age[p] = self.num(0, 18) - fresh
        if history is not None:
            self.age[p] = self.num(180, 3900)
            self.history[p] = history
        return p

    def group(self, n, city=None):
        return [self.person(city) for _ in range(n)]

    def at(self, day, low=8, high=22):
        return day * DAY + self.r.randrange(low * HOUR, high * HOUR)

    def gap(self, low, high):
        return self.num(low * MIN, high * MIN)

    def money(self, low, high):
        unit = self.pick((1, 100, 500, 1000, 1000, 5000))
        return self.num((low + unit - 1) // unit, high // unit) * unit

    def net(self, amount, low=30, high=550):
        # Retention in basis points, with optional rounding down to whole hundreds.
        unit = self.pick((1, 1, 10, 100))
        return amount * (10000 - self.num(low, high)) // (10000 * unit) * unit

    def split(self, amount, n):
        weights = [self.num(3, 17) for _ in range(n)]
        parts = [amount * w // sum(weights) for w in weights]
        parts[-1] += amount - sum(parts)
        return parts

    def pay(self, t, src, dst, value, channel=None, city=None, kind=None):
        channel = channel or self.pick(("mobile", "mobile", "web"))
        self.rows.append((t, src, dst, value, channel, city or self.home[src], kind or self.kind))

    def mule_chain(self, waves, m):
        first = self.num(3, 19)
        days = sorted(self.r.sample(range(first, first + 10), waves))
        route = [self.person(fresh=days[0]) if self.r.random() < .58
                 else self.person(quiet=True) for _ in range(m)]
        route.append(self.person())
        for day in days:
            t, value, src = self.at(day, 0, 19), self.money(90000, 750000), self.person()
            for dst in route:
                self.pay(t, src, dst, value)
                t += self.gap(2, 66)
                src, value = dst, self.net(value)

    def split_merge(self, n):
        day = self.num(5, 28)
        src, end = self.person(history=day), self.person()
        t = self.at(day, 1, 20)
        for _ in range(n):
            mid = self.person(fresh=day) if self.r.random() < .5 else self.person(quiet=True)
            value = self.money(45000, 390000)
            t += self.num(20, 510)
            self.pay(t, src, mid, value)
            self.pay(t + self.gap(3, 105), mid, end, self.net(value, 15, 850))

    def ring(self, n, laps):
        members = self.group(n)
        t, value = self.at(self.num(1, 23), 0, 24), self.money(140000, 1900000)
        for _ in range(laps):
            for src, dst in zip(members, members[1:] + members[:1]):
                self.pay(t, src, dst, value)
                t += self.gap(2, 83)
                value = self.net(value, 0, 175)
            t += self.gap(40, 900)

    def structuring(self, n):
        first = self.num(6, 23)
        src = self.person(history=first)
        dest = self.group(self.num(2, 4))
        days = sorted(self.r.sample(range(first, first + 6), self.num(2, 4)))
        limit = self.pick((50000, 100000, 200000, 500000))
        channel = self.pick(("mobile", "atm", "web"))
        offset = self.num(1, 50)
        for i in range(n):
            if i == 0 or i * len(days) // n != (i - 1) * len(days) // n:
                t = self.at(days[i * len(days) // n], 0, 19)
            value = limit - self.pick((offset, self.num(1, 60))) * (limit // 1000)
            self.pay(t, src, dest[i % len(dest)], value, channel)
            t += self.gap(1, 24)

    def cloned_cards(self, n, uses):
        home, far = self.pick((("Актобе", "Алматы"), ("Астана", "Атырау"),
                               ("Уральск", "Шымкент"), ("Алматы", "Астана")))
        day = self.num(7, 28)
        sinks = self.group(2, far)
        t = self.at(day, 8, 18)
        for _ in range(n):
            holder = self.person(home, history=day)
            self.pay(t, holder, self.pick(self.local_shops[home]), self.num(850, 16800),
                     "card", kind="ordinary")
            u = t + self.gap(4, 33)
            k = self.num(0, 1)
            for i in range(uses):
                j = (i + k) % 2
                amount = self.num(4, 32) * 5000 if j else self.money(18000, 145000)
                self.pay(u, holder, sinks[j], amount, ("card", "atm")[j], far)
                u += self.num(25, 400)
            t += self.gap(12, 51)

    def takeover(self, n, drains):
        day = self.num(8, 26)
        hub, exit_account = self.person(fresh=day), self.person()
        t = self.at(day, 0, self.pick((5, 21)))
        for _ in range(n):
            holder = self.person(history=day)
            total, channel = self.num(25, 950), self.pick(("web", "mobile"))
            self.pay(t, holder, hub, total, channel)
            for _ in range(drains):
                t += self.num(15, 385)
                value = self.money(65000, 480000)
                self.pay(t, holder, hub, value, channel)
                total += value
            t += self.gap(1, 42)
            self.pay(t, hub, exit_account, self.net(total))
            t += self.gap(5, 95)

    def scam_pool(self, n, batch):
        day = self.num(3, 24)
        hub, exit_account = self.person(fresh=day), self.person()
        t, total = self.at(day, 7, 19), 0
        for i in range(1, n + 1):
            t += self.gap(3, 135)
            value = self.money(105000, 920000)
            self.pay(t, self.person(), hub, value)
            total += value
            if i % batch == 0 or i == n:
                t += self.gap(2, 54)
                self.pay(t, hub, exit_account, self.net(total, 60, 800))
                total = 0

    def dormant(self, ins, outs):
        hub = self.person(quiet=True)
        self.age[hub] = self.num(500, 4100)
        t, total = self.at(self.num(19, 28), 0, 5), 0
        for _ in range(ins):
            value = self.money(260000, 1250000)
            self.pay(t, self.person(), hub, value)
            total += value
            t += self.gap(1, 17)
        for part in self.split(self.net(total, 20, 700), outs):
            self.pay(t, hub, self.person(), part)
            t += self.num(25, 540)

    def bait_payments(self, n):
        day = self.num(2, 25)
        hub, end = self.person(fresh=day), self.person()
        t, total, last = self.at(day, 8, 16), 0, 0
        for _ in range(n):
            victim = self.person()
            bait = self.num(4, 24) * 500
            self.pay(t, hub, victim, bait)
            value = bait * self.num(8, 35)
            u = t + self.gap(9, 270)
            self.pay(u, victim, hub, value)
            last, total = max(last, u), total + value
            t += self.gap(4, 45)
        self.pay(last + self.gap(3, 58), hub, end, self.net(total))

    def coordinated(self, n, m):
        day = self.num(1, 28)
        targets = self.group(m)
        t = self.at(day, 0, 20)
        amounts = {dst: self.money(35000, 280000) for dst in targets}
        for _ in range(n):
            src = self.person(fresh=day)
            u = t + self.gap(0, 55)
            for dst in self.r.sample(targets, m):
                self.pay(u, src, dst, self.net(amounts[dst], 0, 220))
                u += self.num(15, 420)

    def payroll(self):
        city = self.pick(CITIES)
        company = self.person(city, quiet=True)
        self.age[company] = self.num(400, 4100)
        day = self.pick([d for d in (*range(9), *range(24, 30))
                         if (self.start.weekday() + d) % 7 < 5])
        t = self.at(day, 9, 17)
        rates = [self.num(30, 118) * 5000 for _ in range(self.num(3, 7))]
        for employee in self.group(self.num(12, 20), city):
            value = self.pick(rates) + self.pick((0, 0, self.num(-9000, 9000)))
            self.pay(t, company, employee, value, "web")
            t += self.num(1, 103)

    def gift(self):
        city = self.pick(CITIES)
        host = self.person(city)
        fee = self.pick((2000, 3000, 5000, 7000, 10000, 15000))
        t, total = self.at(self.num(2, 24), 8, 13), fee
        for friend in self.group(self.num(6, 15), city):
            value = self.pick((fee, fee, fee, fee * 2))
            self.pay(t, friend, host, value, "mobile")
            total += value
            t += self.gap(4, 155)
        self.pay(t + self.gap(90, 860), host, self.pick(self.shops),
                 total - self.num(1, fee), "card")

    def vehicle(self):
        for _ in range(self.num(1, 3)):
            day, city = self.num(7, 29), self.pick(CITIES)
            buyer, owner = self.person(city, history=day), self.person(city)
            self.pay(self.at(day, 9, 19), buyer, owner, self.num(12, 80) * 50000)

    def rent(self):
        city = self.pick(CITIES)
        owner, total = self.person(city), 0
        for tenant in self.group(self.num(3, 6), city):
            value = self.num(16, 48) * 5000
            self.pay(self.at(self.num(0, 6)), tenant, owner, value)
            total += value
        self.pay(self.at(self.num(7, 13)), owner, self.pick(self.shops),
                 self.net(total, 1500, 5500), "web")

    def seller(self):
        city = self.pick(CITIES)
        vendor = self.person(city)
        clients = self.group(self.num(6, 12), city)
        price, total = self.num(13, 85) * 100, 0
        for client in clients + self.r.choices(clients, k=self.num(2, 7)):
            value = price * self.num(1, 5)
            self.pay(self.at(self.num(1, 17), 9, 20), client, vendor, value, "mobile")
            total += value
        supplier = self.person(city)
        self.pay(self.at(self.num(18, 23), 9, 17), vendor, supplier,
                 self.net(total, 1900, 5100))

    def family(self):
        city = self.pick(CITIES)
        parent, relative = self.group(2, city)
        student = self.person(self.pick([c for c in CITIES if c != city]))
        for day in sorted(self.r.sample(range(0, 28, 4), self.num(2, 4))):
            t, value = self.at(day, 8, 20), self.num(3, 15) * 5000
            self.pay(t, parent, relative, value, "mobile")
            self.pay(t + self.gap(6, 390), relative, student,
                     value + self.pick((-2000, -1000, 0, 0, 5000)), "mobile")

    def trip(self):
        home, dest = self.r.sample(CITIES, 2)
        person = self.person(home)
        leave, length = self.num(3, 18), self.num(2, 6)
        back = leave + length + 2
        self.away[person] = leave, back
        self.pay(self.at(leave, 6, 11), person, self.pick(self.local_shops[home]),
                 self.num(1200, 29000), "card")
        for day in range(leave + 2, back):
            for _ in range(self.num(1, 3)):
                self.pay(self.at(day, 8, 22), person, self.pick(self.local_shops[dest]),
                         self.num(900, 38000), "card", dest)
        self.pay(self.at(back + 1, 8, 20), person,
                 self.pick(self.local_shops[home]), self.num(900, 16000), "card")

    def night_shift(self):
        worker = self.person()
        shops = self.r.sample(self.local_shops[self.home[worker]], 2)
        for day in sorted(self.r.sample(range(30), self.num(4, 10))):
            self.pay(self.at(day, 0, 5), worker, self.pick(shops),
                     self.num(490, 7600), "card")

    def taxi(self):
        city = self.pick(CITIES)
        driver = self.person(city)
        days = self.r.sample(range(29), self.num(2, 5))
        riders = self.group(self.num(7, 13), city)
        slots = [d * DAY + 16 * HOUR + i * 30 * MIN for d in days for i in range(16)]
        rides = self.r.sample(slots, len(riders))
        for rider, start in zip(riders, rides):
            self.pay(start + self.gap(0, 18), rider, driver,
                     self.num(14, 110) * 50, "mobile")
        self.pay(self.at(max(rides) // DAY + 1, 7, 12), driver,
                 self.pick(self.local_shops[city]), self.num(4, 14) * 1000, "card")

    def installments(self):
        client, shop = self.person(), self.pick(self.shops)
        start = self.num(0, 7)
        value = self.pick((19900, 29990, 49900, 99900))
        for i in range(self.num(3, 4)):
            self.pay(self.at(start + 7 * i, 9, 19), client, shop, value, "web")

    def ordinary_amount(self, src, channel):
        # Interpolate a right-skewed distribution, then apply a personal scale.
        knots = ((0, 350), (.12, 2600), (.5, 9100), (.8, 17200),
                 (.9, 24600), (.98, 39000), (.99, 47000), (1, 71000))
        q = self.r.random()
        for (p, a), (next_p, b) in zip(knots, knots[1:]):
            if q <= next_p:
                raw = (a + (q - p) * (b - a) / (next_p - p)) * self.scale[src]
                unit = 1 if channel == "card" else self.pick((1, 100, 100, 500, 1000))
                return max(1, round(raw / unit)) * unit

    def background(self):
        active = [p for p in self.people if p not in self.quiet]
        peers = {}
        for p in active:
            local = [q for q in active if self.home[q] == self.home[p] and q != p]
            peers[p] = self.r.sample(local, min(len(local), self.num(2, 5)))
        used = {src for _, src, *_ in self.rows}
        required = [(p, 30) for p in active if p not in used]
        for p, before in self.history.items():
            required.extend([(p, before)] * self.num(3, 7))
        weights = [self.r.lognormvariate(0, .78) for _ in active]
        extra = self.r.choices(active, weights, k=ROWS - len(self.rows) - len(required))
        # Guarantee that all fourteen merchants occur, even in sparse local markets.
        remaining_shops = [s for s in self.shops if not any(row[2] == s for row in self.rows)]
        for src, before in required + [(p, 30) for p in extra]:
            day = self.r.randrange(before)
            if src in self.away:
                left, back = self.away[src]
                while left <= day <= back:
                    day = self.r.randrange(before)
            slot = self.r.choices(((0, 6), (6, 8), (8, 12), (12, 17), (17, 22), (22, 24)),
                                  (1, 4, 22, 32, 35, 6))[0]
            t = self.at(day, *slot)
            if remaining_shops or self.r.random() < .36:
                shops = self.local_shops[self.home[src]] if self.r.random() < .74 else self.shops
                dst = remaining_shops.pop() if remaining_shops else self.pick(shops)
                channel = self.pick(("card", "card", "card", "mobile", "web"))
            else:
                dst = self.pick(peers[src]) if peers[src] and self.r.random() < .69 else src
                while dst == src:
                    dst = self.pick(active)
                channel = self.pick((self.preferred[src], "mobile", "mobile", "web", "atm"))
            self.pay(t, src, dst, self.ordinary_amount(src, channel), channel)

    def build(self):
        for kind, args in episodes(self.r).items():
            self.kind = kind
            getattr(self, kind)(*args)
        for kind in self.r.sample(TRAPS, self.num(5, 9)):
            self.kind = kind
            getattr(self, kind)()
        self.kind = "ordinary"
        self.background()

    def write(self, path, labels):
        with path.open("w", encoding="utf-8", newline="") as f, \
                labels.open("w", encoding="utf-8", newline="") as g:
            data, key = csv.writer(f), csv.writer(g)
            data.writerow(FIELDS)
            key.writerow(LABELS)
            for i, row in enumerate(sorted(self.rows, key=lambda x: x[0]), 1):
                seconds, src, dst, value, channel, city, kind = row
                tid = f"T{i:06d}"
                stamp = (self.start + timedelta(seconds=seconds)).strftime(STAMP)
                data.writerow((tid, stamp, src, dst, value, channel, city,
                               self.age[src] + seconds // DAY))
                key.writerow((tid, int(kind in SCHEMES), kind))


def verify(path, labels):
    def check(ok, problem):
        if not ok:
            raise ValueError(f"{path}: {problem}")

    counts = Counter()
    origins, receivers = {}, set()
    previous = None
    with path.open(encoding="utf-8", newline="") as f, \
            labels.open(encoding="utf-8", newline="") as g:
        data, key = csv.reader(f), csv.reader(g)
        check(tuple(next(data)) == FIELDS and tuple(next(key)) == LABELS, "columns")
        rows, answers = list(data), list(key)
    check(len(rows) == len(answers) == ROWS, "row count")
    for i, (row, answer) in enumerate(zip(rows, answers), 1):
        tid, stamp, src, dst, value, channel, city, age = row
        label_id, label, kind = answer
        check(tid == label_id == f"T{i:06d}", f"ID or label coverage at row {i}")
        check(kind in SCHEMES or kind in TRAPS or kind == "ordinary", f"{tid} kind")
        check(label == str(int(kind in SCHEMES)), f"{tid} label")
        counts[kind] += 1
        date = datetime.strptime(stamp, STAMP)
        if previous is not None:
            check(previous <= date and (previous.year, previous.month) == (date.year, date.month),
                  f"{tid} date order or month")
        previous = date
        check(date.strftime(STAMP) == stamp and date.day <= 30, f"{tid} timestamp")
        check(src and dst and src != dst and int(value) > 0, f"{tid} transfer")
        check(channel in CHANNELS and city in CITIES, f"{tid} channel or city")
        origin = date.date() - timedelta(days=int(age))
        check(int(age) >= 0 and origins.setdefault(src, origin) == origin, f"{tid} age")
        receivers.add(dst)
    check(len(origins) == 191 and len(receivers - origins.keys()) == 14, "account counts")
    check(5 <= len(counts.keys() & SCHEMES.keys()) <= 9, "scheme count")
    check(5 <= len(counts.keys() & set(TRAPS)) <= 9, "trap count")
    check(80 <= sum(counts[k] for k in SCHEMES) <= 130, "suspicious share")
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
    totals, files, shares = Counter(), Counter(), []
    for seed in range(args.first_seed, args.first_seed + args.count):
        path = args.out_dir / f"exam-{seed}.csv"
        labels = args.out_dir / f"exam-{seed}-labels.csv"
        month = Month(seed)
        month.build()
        month.write(path, labels)
        counts = verify(path, labels)
        totals.update(counts)
        files.update(counts.keys())
        shares.append(sum(counts[k] for k in SCHEMES) / ROWS)
    print(f"Verified {args.count} pairs, {sum(totals.values())} rows. "
          f"Suspicious: {min(shares):.1%} to {max(shares):.1%}, "
          f"mean {sum(shares) / len(shares):.2%}")
    print(f"{'kind':<18} {'label':>5} {'files':>6} {'rows':>8}")
    for kind in (*SCHEMES, *TRAPS, "ordinary"):
        print(f"{kind:<18} {int(kind in SCHEMES):>5} {files[kind]:>6} {totals[kind]:>8}")


if __name__ == "__main__":
    main()
