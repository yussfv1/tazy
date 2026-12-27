"""Generate paired transfer and ground-truth CSVs, then audit the exported data."""
import argparse
import csv
import random
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path

FIELDS = "transaction_id timestamp sender_account receiver_account amount channel city sender_account_age_days".split()
LABELS = ["transaction_id", "label", "kind"]
FORMAT = "%Y-%m-%d %H:%M:%S"
CITIES = "Актобе Алматы Астана Шымкент Караганда Атырау Уральск".split()
CHANNELS = "mobile atm card web".split()
SCHEMES = ("split_tree", "shadow_exchange", "double_refund", "web_takeover",
           "advance_fee", "ponzi", "card_testing", "ghost_pay", "atm_pool", "split_invoice")
TRAPS = ("payroll", "big_purchase", "tuition", "camp_cancel", "club_dues",
         "savings_circle", "group_tickets", "fare_batch", "insurance", "auto_saving")
DAY = 86400
HOUR = 3600
SIZE = 1000


def portions(r, total, n):
    """Integer split, retaining the entire balance, including rounding."""
    weights = [r.uniform(.35, 1.8) for _ in range(n)]
    parts = [round(total * w / sum(weights)) for w in weights[:-1]]
    return parts + [total - sum(parts)]


def plan(r):
    # Sample story sizes before assigning any accounts or times. Keep whole stories.
    names = r.sample(SCHEMES, r.randint(5, 9))
    while True:
        pick = r.randint
        params = {
            "split_tree": (pick(3, 5), pick(2, 4)),
            "shadow_exchange": (pick(5, 10), 2),
            "double_refund": (pick(4, 7), 3),
            "web_takeover": (pick(2, 3), pick(4, 7)),
            "advance_fee": (pick(3, 5), pick(3, 4)),
            "ponzi": (pick(5, 10), 2),
            "card_testing": (pick(5, 10), 2),
            "ghost_pay": (pick(7, 14), 1),
            "atm_pool": (pick(2, 3), pick(4, 7)),
            "split_invoice": (pick(3, 5), pick(3, 5)),
        }
        expected = {}
        for name in names:
            n, k = params[name]
            expected[name] = n * k + (n if name == "split_tree" else int(name == "ponzi"))
        if 80 <= sum(expected.values()) <= 130:
            return {name: params[name] for name in names}, expected


class Month:
    def __init__(self, r):
        self.r = r
        self.i = r.randint
        self.pick = r.choice
        self.start = datetime(self.i(2024, 2026), self.pick([4, 6, 9, 11]), 1)
        self.ids = ["KZ%08d" % x for x in r.sample(range(10000000, 100000000), 205)]
        self.people = list(range(191))
        self.shops = list(range(191, 205))
        self.home = r.choices(CITIES, [16, 25, 21, 12, 11, 8, 7], k=191)
        self.age = [self.i(1, 75) if r.random() < .055 else self.i(90, 4450)
                    for _ in self.people]
        self.free = self.people.copy()
        self.business = set()
        self.busy = set()
        self.rows = []
        self.payday = self.i(4, 10)
        while (self.start.weekday() + self.payday) % 7 >= 5:
            self.payday -= 1
        self.kind = "ordinary"
        self.used = set()
        # Seven local shops and a national chain stay available for everyday
        # purchases even when all six specialist billers appear in the month.
        self.services = r.sample(self.shops[8:], 6)

    def take(self, n=1, city=None, business=False):
        pool = self.free
        local = [x for x in pool if self.home[x] == city] if city else pool
        accounts = self.r.sample(local, min(n, len(local)))
        if len(accounts) < n:
            accounts.extend(self.r.sample([x for x in pool if x not in accounts], n-len(accounts)))
        for x in accounts:
            pool.remove(x)
            if city:
                self.home[x] = city
            if business:
                self.business.add(x)
                self.age[x] = self.i(250, 5200)
        return accounts

    def time(self, day, first=8, last=21):
        return day * DAY + self.i(first * HOUR, (last + 1) * HOUR - 1)

    def add(self, t, a, b, value, channel="mobile", city=None, kind=None):
        while t in self.used:
            t += 1
        self.used.add(t)
        assert 0 <= t < 30 * DAY and a != b and isinstance(value, int) and value > 0
        self.rows.append((t, a, b, value, channel, city or self.home[a], kind or self.kind))

    def app(self):
        return self.pick(["mobile"] * 4 + ["web", "atm"])

    def weekdays(self, count):
        # Four occurrences of the same weekday.
        first = self.i(0, 30 - 1 - 7 * (count - 1))
        return range(first, first + 7 * count, 7)

    def payroll(self):
        employer, = self.take(business=True)
        workers = self.take(self.i(14, 18), self.home[employer])
        self.staff = set(workers)
        self.salaries = self.r.sample(range(128000, 590001), len(workers))
        t = self.time(self.payday, 9, 16)
        for employee, pay in zip(workers, self.salaries):
            self.add(t, employer, employee, pay, "web")
            t += self.i(2, 46)
        self.payrun = employer, t

    def big_purchase(self):
        for _ in range(self.i(2, 4)):
            buyer, seller = self.take(2)
            self.add(self.time(self.i(0, 29), 9, 18), buyer, seller,
                     self.i(60, 400) * 10000, self.pick(["mobile", "web"]))

    def tuition(self):
        college = self.services.pop()
        fee = self.i(65, 320) * 1000
        due = self.i(3, 28)
        for student in self.take(self.i(5, 10)):
            self.add(self.time(due-self.i(0, 3)), student, college,
                     fee * self.pick([1, 1, 1, 2]), self.app())

    def camp_cancel(self):
        organizer, = self.take(business=True)
        price = self.i(12, 55) * 1000
        start = self.i(0, 16)
        t = self.time(start + self.i(6, 12), 9, 16)
        for parent in self.take(self.i(5, 8), self.home[organizer]):
            value = price * self.pick([1, 1, 1, 2])
            self.add(self.time(start+self.i(0, 4)), parent, organizer, value, self.app())
            self.add(t, organizer, parent, value, "web")
            t += self.i(20, 420)

    def club_dues(self):
        coach, = self.take()
        team = self.take(self.i(4, 7), self.home[coach])
        price = self.i(3, 14) * 500
        for d in self.weekdays(self.i(3, 4)):
            for x in self.r.sample(team, self.i(3, len(team))):
                self.add(self.time(d, 16, 21), x, coach, price)

    def savings_circle(self):
        group = self.take(self.i(4, 6), self.pick(CITIES))
        due = self.i(3, 12) * 5000
        for d, beneficiary in zip(self.weekdays(4), group):
            for x in group:
                if x != beneficiary:
                    self.add(self.time(d), x, beneficiary, due, self.app())

    def group_tickets(self):
        host, = self.take()
        friends = self.take(self.i(4, 9), self.home[host])
        price = self.i(20, 200) * 250
        t = self.time(self.i(0, 26), 9, 18)
        self.add(t, host, self.services.pop(), price * (1+len(friends)), "card")
        for x in friends:
            self.add(t+self.i(240, 36*HOUR), x, host, price)

    def fare_batch(self):
        provider = self.services.pop()
        fare = self.pick([80, 90, 100, 110, 120, 150])
        group = self.take(self.i(4, 7), self.pick(CITIES))
        for d in self.r.sample(range(30), self.i(2, 4)):
            t = self.time(d, *self.pick([(0, 4), (5, 6), (22, 22)]))
            for x in group:
                self.add(t, x, provider, fare * self.i(1, 3), "card")
                t += self.i(2, 55)

    def insurance(self):
        insurer, = self.take(business=True)
        garage, parts = self.services.pop(), self.services.pop()
        for owner in self.take(self.i(2, 4)):
            t = self.time(self.i(0, 23), 9, 15)
            payout = self.i(120000, 550000)
            self.add(t, insurer, owner, payout, "web")
            cost = payout + self.i(5, 45) * 1000
            labor = round(cost * self.r.uniform(.18, .55) / 100) * 100
            self.add(t+self.i(600, 2*DAY), owner, parts, cost-labor, "card")
            self.add(t+self.i(3*DAY, 5*DAY), owner, garage, labor, self.app())

    def auto_saving(self):
        earner, deposit = self.take(2)
        amount = self.i(2, 18) * 500
        t = self.time(0, 5, 9)
        for d in range(30):
            if (self.start.weekday()+d) % 7 < 5:
                self.add(t+d*DAY+self.i(-90, 90), earner, deposit, amount, "mobile")

    def split_tree(self, n, k):
        # The branches never reconverge. Each intermediary keeps a separate cut.
        source, = self.take()
        branches = self.take(n)
        t = self.time(self.i(0, 27), 0, 22)
        for branch in branches:
            t += self.i(22, 960)
            if self.r.random() < .6:
                self.age[branch] = self.i(1, 35)
            value = self.i(260, 1700) * 1000
            self.add(t, source, branch, value, self.pick(["web", "mobile"]))
            forwarded = round(value * self.r.uniform(.94, .996))
            s = t + self.i(45, 3800)
            for dest, amount in zip(self.take(k), portions(self.r, forwarded, k)):
                self.add(s, branch, dest, amount, self.app())
                s += self.i(30, 720)

    def shadow_exchange(self, n, _):
        # Two desks settle one another's orders in opposite cities, off ledger.
        cities = self.r.sample(CITIES, 2)
        desks = [self.take(city=c, business=True)[0] for c in cities]
        fee = self.i(35, 430)
        days = self.r.sample(range(29), n)
        for j, d in enumerate(days):
            side = j % 2
            client, = self.take(city=cities[side])
            recipient, = self.take(city=cities[1-side])
            t = self.time(d, 7, 22)
            value = self.i(87000, 980000)
            self.add(t, client, desks[side], value, self.app())
            self.add(t+self.i(50, 2400), desks[1-side], recipient,
                     round(value * (10000-fee) / 10000), self.pick(["mobile", "web"]))

    def double_refund(self, n, _):
        # Accomplices make sham purchases. A second copy of each refund is
        # diverted to a single insider, even for oddly priced items.
        store, = self.take(business=True)
        insider, = self.take()
        first = self.i(0, 21)
        for x in self.take(n, self.home[store]):
            t = self.time(first+self.i(0, 4), 9, 19)
            value = self.i(25800, 233000)
            self.add(t, x, store, value, "card")
            t += self.i(1200, 36*HOUR)
            self.add(t, store, x, value, "web")
            self.add(t+self.i(18, 2700), store, insider, value, self.pick(["web", "mobile"]))

    def web_takeover(self, n, k):
        remote = self.pick(CITIES)
        for _ in range(n):
            local = self.pick([c for c in CITIES if c != remote])
            owner, = self.take(city=local)
            drop, = self.take(city=remote)
            self.busy.add(owner)
            self.age[owner] = self.i(300, 4100)
            t = self.time(self.i(1, 28), 8, 21)
            # Cardholder is still shopping at home while the web session is live.
            self.add(t+self.i(2, 32), owner, self.local_shop(owner), self.i(800, 15600),
                     "card", kind="ordinary")
            amount = self.i(15, 88) * 10000
            for j in range(k):
                if j == k-1:
                    amount = self.i(1435, 29000)
                self.add(t, owner, drop, amount, "web", remote)
                t += self.i(35, 340)
                amount = max(30000, round(amount*self.r.uniform(.51, .98) / 1000) * 1000)

    def advance_fee(self, n, k):
        # A scripted sequence of escalating charges repeated on different dates.
        collectors = self.take(k)
        prices = [self.i(26, 98) * 100]
        for _ in collectors[1:]:
            prices.append(round(prices[-1] * self.r.uniform(2.4, 4.7) / 100) * 100)
        for victim, d in zip(self.take(n), self.r.sample(range(23), n)):
            t = self.time(d, 8, 18)
            for collector, amount in zip(collectors, prices):
                self.add(t, victim, collector, amount, self.app())
                t += self.i(1500, 33*HOUR)

    def ponzi(self, n, _):
        host, previous = self.take(2)
        rate = self.i(12, 38)
        t = self.time(self.i(0, 3), 8, 19)
        stake = self.i(18, 63) * 1000
        self.add(t, previous, host, stake)
        for newcomer in self.take(n):
            t += self.i(11*HOUR, 57*HOUR)
            payout = round(stake * (100+rate) / 100)
            stake = round(payout * self.r.uniform(1.01, 1.07) / 100) * 100
            self.add(t, newcomer, host, stake, self.app())
            self.add(t+self.i(60, 3100), host, previous, payout, self.pick(["web", "mobile"]))
            previous = newcomer

    def card_testing(self, n, _):
        # Only posted microcharges are visible. The same script runs on many cards.
        gateway = self.services.pop()
        t = self.time(self.i(0, 28), 0, 23)
        first, second = self.i(3, 74), self.i(181, 945)
        for card in self.take(n):
            self.add(t, card, gateway, first, "card")
            self.add(t+self.i(6, 140), card, gateway, second, "card")
            t += self.i(4, 98)

    def ghost_pay(self, n, _):
        employer, t = self.payrun
        ghosts = self.take(self.i(1, 2))
        t += self.i(120, 3900)
        for j, amount in enumerate(self.salaries[:n]):
            self.add(t, employer, ghosts[j % len(ghosts)], amount, "web")
            t += self.i(3, 88)

    def atm_pool(self, n, k):
        collector, = self.take()
        cities = self.r.sample(CITIES, 2)
        # Both teams get a common start signal. One member per team rotates out.
        sizes = [k//2, k-k//2]
        crews = [self.take(size+1, city=c) for c, size in zip(cities, sizes)]
        for d in self.r.sample(range(29), n):
            start = self.time(d, 5, 22)
            for crew, size in zip(crews, sizes):
                t = start + self.i(0, 180)
                for x in self.r.sample(crew, size):
                    self.add(t, x, collector, self.i(18, 130)*5000, "atm")
                    t += self.i(65, 380)

    def split_invoice(self, n, k):
        payer, supplier = self.take(2)
        self.busy.add(payer)
        total = self.i(312000, 1250000)
        channel = self.pick(["web", "mobile"])
        for d in self.r.sample(range(29), n):
            t = self.time(d, 6, 21)
            for value in portions(self.r, total, k):
                self.add(t, payer, supplier, value, channel)
                t += self.i(15, 850)

    def local_shop(self, x):
        i = CITIES.index(self.home[x])
        return self.pick([self.shops[i], self.shops[i], self.shops[7]])

    def ordinary(self):
        r, pick = self.r, self.pick
        self.kind = "ordinary"
        people = [x for x in self.people if x not in self.business]
        retail = self.shops[:8] + self.services
        weights = [r.lognormvariate(0, 1.05) for x in self.people]
        for x in sorted(self.busy):
            weights[x] = r.uniform(3, 6)
        # Each person has a small, stable social circle, places to shop, a
        # preferred banking channel and a personal spending/time profile.
        profiles = {}
        for x in people:
            other = [y for y in people if y != x]
            local = [y for y in other if self.home[y] == self.home[x]]
            kin = pick(local if local and r.random() < .69 else other)
            circle = r.sample(other, 3)
            main = pick(["mobile"] * 7 + ["web", "atm"])
            profiles[x] = (kin, circle, self.local_shop(x), main,
                           r.lognormvariate(0, .29), pick([9, 12, 13, 17, 19, 20]))

        def price(x, scale=1):
            raw = 9250 * profiles[x][4] * scale * r.lognormvariate(0, .72)
            if raw > 36000:
                raw = 36000 + (raw-36000)*.55
            unit = pick([1, 1, 10, 50, 100, 100, 500, 1000])
            return max(unit, round(raw / unit)*unit)

        def hour(x, d):
            p = r.random()
            if p < .018:
                return self.time(d, 0, 5)
            if p < .08:
                return self.time(d, *pick([(6, 7), (22, 23)]))
            if p < .52:
                center = profiles[x][5]
                return self.time(d, center-1, center+1)
            return self.time(d)

        def payment(x, d=None, shop=None):
            kin, circle, favorite, main, _, _ = profiles[x]
            if d is None:
                if r.random() < (.48 if x in self.staff else .16):
                    d = self.payday + self.i(0, 3)
                else:
                    d = self.i(0, 29)
            if shop is not None or r.random() < .41:
                y = shop if shop is not None else pick([favorite, favorite,
                                                        self.local_shop(x), pick(retail)])
                channel = pick(["card"] * 6 + ["mobile"] * 3 + ["web"])
                amount = price(x, .90)
            else:
                y = pick([kin, kin, pick(circle), pick(circle), pick(people)])
                if y == x:
                    y = kin
                channel = main if r.random() < .7 else self.app()
                amount = price(x, 1.09)
            self.add(hour(x, d), x, y, amount, channel)

        # Include every receiving-only shop, and give some shoppers a weekly routine.
        for shop in self.shops:
            payment(pick(people), shop=shop)
        regulars = r.choices(people, weights=[weights[x] for x in people], k=46)
        for x in dict.fromkeys(regulars):
            for d in self.weekdays(self.i(3, 4)):
                self.add(hour(x, d), x, profiles[x][2], price(x, 1.05), "card")
        for x in r.sample(people, self.i(21, 33)):
            value = max(500, round(price(x)/500) * 500)
            for d in self.weekdays(self.i(2, 4)):
                self.add(hour(x, d), x, profiles[x][0], value, profiles[x][3])
        paid = Counter(row[1] for row in self.rows if row[-1] == "ordinary")
        for x in people:
            for _ in range((6 if x in self.busy else 1)-paid[x]):
                payment(x)
        assert len(self.rows) <= SIZE
        unfilled = sorted(set(range(30)) - {t//DAY for t, *_ in self.rows})
        for j, x in enumerate(r.choices(people, weights=[weights[x] for x in people],
                                       k=SIZE-len(self.rows))):
            payment(x, unfilled[j] if j < len(unfilled) else None)

    def generate(self):
        stories, expected = plan(self.r)
        traps = list(TRAPS[:2]) + self.r.sample(TRAPS[2:], self.i(3, 7))
        for self.kind in traps:
            getattr(self, self.kind)()
        for self.kind, params in stories.items():
            getattr(self, self.kind)(*params)
        assert Counter(row[-1] for row in self.rows if row[-1] in SCHEMES) == expected
        self.ordinary()
        self.rows.sort()

    def export(self, data_path, label_path):
        with data_path.open("w", encoding="utf-8", newline="") as data, \
             label_path.open("w", encoding="utf-8", newline="") as labels:
            tx = csv.writer(data)
            truth = csv.writer(labels)
            tx.writerow(FIELDS)
            truth.writerow(LABELS)
            for j, (t, a, b, amount, channel, city, kind) in enumerate(self.rows, 1):
                key = f"T{j:06d}"
                date = self.start + timedelta(seconds=t)
                tx.writerow([key, date.strftime(FORMAT), self.ids[a], self.ids[b],
                             amount, channel, city, self.age[a]+t//DAY])
                truth.writerow([key, int(kind in SCHEMES), kind])


def verify(data_path, label_path):
    """Reopen both CSVs. Validate the data that will actually be consumed."""
    def check(ok, message):
        if not ok:
            raise ValueError(f"{data_path.name}: {message}")

    with data_path.open(encoding="utf-8", newline="") as data, \
         label_path.open(encoding="utf-8", newline="") as labels:
        tx = csv.reader(data)
        truth = csv.reader(labels)
        check(next(tx) == FIELDS and next(truth) == LABELS, "column names or order")
        rows, answers = list(tx), list(truth)
    check(len(rows) == len(answers) == SIZE, "row count")
    counts = Counter()
    amounts = []
    senders = {}
    receivers = set()
    dates = set()
    previous = None
    for j, (row, answer) in enumerate(zip(rows, answers), 1):
        key, time, a, b, value, channel, city, age = row
        ref, flag, kind = answer
        check(key == ref == f"T{j:06d}", f"missing, duplicated or misplaced id at {j}")
        check(kind in (*SCHEMES, *TRAPS, "ordinary") and flag == str(int(kind in SCHEMES)),
              f"label at {key}")
        counts[kind] += 1
        dt = datetime.strptime(time, FORMAT)
        check(time == dt.strftime(FORMAT) and (previous is None or dt >= previous), f"time at {key}")
        previous = dt
        dates.add(dt.date())
        check(a and b and a != b and value.isdigit() and int(value) > 0, f"transfer at {key}")
        check(channel in CHANNELS and city in CITIES, f"channel/city at {key}")
        opening = dt.date() - timedelta(days=int(age))
        check(int(age) >= 0 and senders.setdefault(a, opening) == opening, f"age at {key}")
        receivers.add(b)
        if kind == "ordinary":
            amounts.append(int(value))
    check(len({(d.year, d.month) for d in dates}) == 1 and len(dates) == 30, "month coverage")
    check(len(receivers | senders.keys()) == 205 and len(receivers - senders.keys()) == 14,
          "population or receiving-only accounts")
    for names in (SCHEMES, TRAPS):
        check(5 <= len(set(counts).intersection(names)) <= 9, "story count")
    suspicious = sum(counts[k] for k in SCHEMES)
    check(.08 <= suspicious/len(rows) <= .13, "suspicious share")
    return counts, suspicious, amounts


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
    shares, amounts = [], []
    for seed in range(args.first_seed, args.first_seed+args.count):
        month = Month(random.Random(seed))
        month.generate()
        data = args.out_dir / f"exam-{seed}.csv"
        labels = args.out_dir / f"exam-{seed}-labels.csv"
        month.export(data, labels)
        counts, suspicious, ordinary = verify(data, labels)
        totals.update(counts)
        files.update(counts.keys())
        shares.append(100*suspicious/SIZE)
        amounts.extend(ordinary)
    print(f"Verified {args.count} pairs, {sum(totals.values())} rows. "
          f"Suspicious: {min(shares):.1f}–{max(shares):.1f}% (mean {sum(shares)/len(shares):.2f}%).")
    amounts.sort()
    print("Ordinary KZT:", "  ".join(f"p{p}={amounts[(len(amounts)-1)*p//100]}"
                                      for p in (50, 90, 99)))
    print(f"{'kind':<20} {'label':>5} {'files':>6} {'rows':>7}")
    for kind in (*SCHEMES, *TRAPS, "ordinary"):
        print(f"{kind:<20} {int(kind in SCHEMES):>5} {files[kind]:>6} {totals[kind]:>7}")


if __name__ == "__main__":
    main()
