// Черновой движок TAZY: чистая функция analyze(rows) без привязки к конкретным номерам счетов.
export const CITY = {
  'Актобе': [50.2839, 57.1670], 'Алматы': [43.2380, 76.9450], 'Астана': [51.1605, 71.4704],
  'Шымкент': [42.3417, 69.5901], 'Караганда': [49.8047, 73.1094], 'Атырау': [47.0945, 51.9238],
  'Уральск': [51.2333, 51.3667],
};
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export function km(a, b) {
  const A = CITY[a], B = CITY[b]; if (!A || !B) return 0;
  const r = Math.PI / 180, dLat = (B[0] - A[0]) * r, dLon = (B[1] - A[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(A[0] * r) * Math.cos(B[0] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
export function parseCSV(text) {
  const [head, ...lines] = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const cols = head.split(',');
  return lines.map(l => {
    const v = l.split(','), o = Object.fromEntries(cols.map((c, i) => [c, v[i]]));
    return { id: o.transaction_id, t: Date.parse(o.timestamp.replace(' ', 'T') + 'Z'), ts: o.timestamp, s: o.sender_account,
      r: o.receiver_account, a: +o.amount, ch: o.channel, city: o.city, age: +o.sender_account_age_days };
  }).sort((x, y) => x.t - y.t || (x.id < y.id ? -1 : 1));
}
const median = a => { if (!a.length) return NaN; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const hourOf = t => new Date(t).getUTCHours();
const isNight = t => { const h = hourOf(t); return h >= 23 || h < 6; };
const THR = [50000, 100000, 200000, 300000, 500000, 1000000];
const belowRound = a => THR.some(T => a < T && a >= T * 0.98);

export function analyze(rows) {
  const out = new Map(), inc = new Map();
  for (const x of rows) { (out.get(x.s) || out.set(x.s, []).get(x.s)).push(x); (inc.get(x.r) || inc.set(x.r, []).get(x.r)).push(x); }
  const O = a => out.get(a) || [], I = a => inc.get(a) || [];
  // магазин: никогда не отправляет, платят много разных людей на протяжении многих дней
  const shop = new Set([...inc.keys()].filter(a => !O(a).length && new Set(I(a).map(x => x.s)).size >= 8 && new Set(I(a).map(x => Math.floor(x.t / DAY))).size >= 7));
  const R = new Map(rows.map(x => [x.id, { why: [], alibi: null }]));
  const hit = (x, w, kind, text) => R.get(x.id).why.push({ w, kind, text });
  const cases = [];
  const p2p = rows.filter(x => !shop.has(x.r)).map(x => x.a).sort((a, b) => a - b);
  const p2p99 = p2p[Math.floor(p2p.length * 0.75)] * 8;

  // зарплата: ≥8 разных получателей за 2 часа днём со старого счёта, который сам переводов не получает
  const payroll = new Set();
  for (const [a, l] of out) {
    if (I(a).length) continue;
    for (let i = 0; i < l.length; i++) {
      const w = l.filter(x => x.t >= l[i].t && x.t <= l[i].t + 2 * HOUR);
      if (new Set(w.map(x => x.r)).size >= 8 && l[i].age > 180 && w.every(x => hourOf(x.t) >= 8 && hourOf(x.t) < 20)) w.forEach(x => payroll.add(x.id));
    }
  }
  // транзит: пришло и ≥80% ушло человеку за 90 минут
  const link = new Map();
  for (const a of inc.keys()) for (const i of I(a)) {
    if (i.a < 60000 || payroll.has(i.id)) continue;
    const next = O(a).filter(o => o.t > i.t && o.t - i.t <= 90 * MIN && !shop.has(o.r));
    const one = next.find(o => o.a >= i.a * 0.8 && o.a <= i.a);
    if (one) { link.set(i.id, [one]); continue; }
    const sum = next.reduce((s, o) => s + o.a, 0);
    if (next.length >= 2 && sum >= i.a * 0.8 && sum <= i.a) link.set(i.id, next);
  }
  const byId = new Map(rows.map(x => [x.id, x]));
  const hasPrev = new Set([...link.values()].flat().map(x => x.id));
  const used = new Set();
  const ringIds = new Set();
  findRings();
  for (const x of rows) if (link.has(x.id) && !hasPrev.has(x.id) && !ringIds.has(x.id)) {
    const seen = new Map([[x.id, 0]]), q = [x.id];
    while (q.length) { const id = q.shift(); for (const n of link.get(id) || []) if (!seen.has(n.id)) { seen.set(n.id, seen.get(id) + 1); q.push(n.id); } }
    const txs = [...seen.keys()].map(i => byId.get(i)).sort((a, b) => a.t - b.t);
    if (txs.length < 3) { txs.forEach(y => hit(y, 25, 'транзит', 'деньги ушли дальше в течение 90 минут')); continue; }
    const split = txs.some(y => (link.get(y.id) || []).length > 1);
    const dur = Math.round((txs.at(-1).t - txs[0].t) / MIN);
    cases.push({ type: split ? 'ромб' : 'цепочка', txs, dur });
    txs.forEach((y, k) => { used.add(y.id); hit(y, 80, split ? 'ромб' : 'цепочка', k === 0 ? `отсюда началась цепочка из ${txs.length} переводов за ${dur} мин` : `шаг ${k + 1} из ${txs.length}: деньги прошли дальше, не задерживаясь`); });
  }
  // кольцо: деньги вернулись к началу
  var rings;
  function dfs(path) {
    const last = path.at(-1);
    if (last.r === path[0].s && path.length >= 3) { rings.push([...path]); return; }
    if (path.length >= 6) return;
    for (const o of O(last.r)) if (o.t > last.t && o.t - path[0].t <= 3 * DAY && o.a <= last.a && o.a >= last.a * 0.9 && !path.some(p => p.s === o.r && p !== path[0])) dfs([...path, o]);
  }
  function findRings() { rings = []; for (const x of rows) if (x.a >= 60000 && !payroll.has(x.id)) dfs([x]); rings.flat().forEach(x => ringIds.add(x.id)); }
  for (const g of rings) { g.forEach(y => used.add(y.id)); cases.push({ type: 'кольцо', txs: g, dur: Math.round((g.at(-1).t - g[0].t) / MIN) }); g.forEach((y, k) => hit(y, 80, 'кольцо', `деньги прошли круг из ${g.length} счетов и вернулись к началу`)); }
  // ночная серия
  for (const [a, l] of out) {
    const n = l.filter(x => isNight(x.t) && !shop.has(x.r));
    for (let i = 0; i < n.length; i++) {
      const w = n.filter(x => x.t >= n[i].t && x.t <= n[i].t + 30 * MIN);
      if (w.length >= 3 && new Set(w.map(x => x.r)).size >= 3 && !w.some(x => used.has(x.id))) {
        w.forEach(x => { used.add(x.id); hit(x, 75, 'ночная серия', `${w.length} переводов разным людям за ${Math.round((w.at(-1).t - w[0].t) / MIN)} мин ночью`); });
        cases.push({ type: 'ночная серия', txs: w, dur: Math.round((w.at(-1).t - w[0].t) / MIN) });
      }
    }
  }
  // сборщик: ≥5 разных отправителей за 48 ч и почти всё ушло одним переводом
  const gift = new Set();
  for (const a of inc.keys()) if (!shop.has(a)) {
    const l = I(a).filter(x => !payroll.has(x.id));
    for (let i = 0; i < l.length; i++) {
      const w = l.filter(x => x.t >= l[i].t && x.t <= l[i].t + 48 * HOUR);
      if (new Set(w.map(x => x.s)).size < 5 || w.some(x => used.has(x.id) || gift.has(x.id))) continue;
      const sum = w.reduce((s, x) => s + x.a, 0);
      const drain = O(a).find(o => o.t > w.at(-1).t && o.t - w.at(-1).t <= DAY && o.a >= sum * 0.7 && o.a <= sum * 1.02);
      if (drain) {
        [...w, drain].forEach(x => { used.add(x.id); hit(x, 75, 'сборщик', `${new Set(w.map(y => y.s)).size} разных людей за ${Math.round((w.at(-1).t - w[0].t) / HOUR)} ч, затем ${Math.round(drain.a / sum * 100)}% ушло одним переводом`); });
        cases.push({ type: 'сборщик', txs: [...w, drain], dur: Math.round((drain.t - w[0].t) / MIN) });
      } else if (new Set(w.map(x => x.a)).size <= 2) w.forEach(x => { gift.add(x.id); R.get(x.id).alibi = `похоже на сбор: ${w.length} одинаковых переводов, деньги остались у получателя`; });
      else w.forEach(x => hit(x, 15, 'много входящих', `${w.length} переводов от разных людей за 2 дня`));
    }
  }
  // дробление под порог
  for (const [a, l] of out) {
    const g = new Map(); l.filter(x => belowRound(x.a)).forEach(x => (g.get(x.r) || g.set(x.r, []).get(x.r)).push(x));
    for (const w of g.values()) if (w.length >= 3 && w.at(-1).t - w[0].t <= DAY) {
      const sum = w.reduce((s, x) => s + x.a, 0);
      w.forEach(x => { used.add(x.id); hit(x, 80, 'дробление', `${w.length} переводов чуть ниже круглой суммы одному получателю, всего ${sum.toLocaleString('ru')} ₸`); });
      cases.push({ type: 'дробление', txs: w, dur: Math.round((w.at(-1).t - w[0].t) / MIN) });
    }
  }
  // телепорт
  for (const [a, l] of out) for (let i = 1; i < l.length; i++) {
    const p = l[i - 1], x = l[i], d = km(p.city, x.city), h = (x.t - p.t) / HOUR;
    if (d > 0 && d / h > 1000) {
      const m = median(l.filter(y => y !== x).map(y => y.a));
      hit(x, 66, 'телепорт', `${p.city} → ${x.city}: ${Math.round(d)} км за ${Math.round(h * 60)} мин`);
      if (x.a > m * 1.5) hit(x, 20, 'сумма', `сумма в ${(x.a / m).toFixed(1)} раза выше обычной для счёта`);
      hit(p, 35, 'телепорт', `через ${Math.round(h * 60)} мин тот же счёт платил в городе ${x.city}`);
      cases.push({ type: 'телепорт', txs: [p, x], dur: Math.round(h * 60), km: d, speed: d / h });
    }
  }
  // скачок суммы
  for (const [a, l] of out) for (const x of l) {
    if (payroll.has(x.id)) { R.get(x.id).alibi = 'похоже на зарплату: много получателей за час, днём, со старого счёта организации'; continue; }
    const o = l.filter(y => y !== x).map(y => y.a), m = o.length ? median(o) : NaN;
    const big = x.a >= 100000 && (o.length >= 2 ? x.a / m >= 10 : x.a >= p2p99);
    if (!big) { if (o.length >= 2 && x.a / m >= 5 && x.a >= 40000 && !shop.has(x.r)) hit(x, 40, 'сумма', `сумма в ${(x.a / m).toFixed(0)} раз выше обычной для счёта`); continue; }
    const text = o.length >= 2 ? `сумма в ${(x.a / m).toFixed(0)} раз выше обычной для счёта` : 'крупная сумма, а обычной истории у счёта почти нет';
    if (shop.has(x.r)) { hit(x, 35, 'сумма', text); R.get(x.id).alibi = `похоже на покупку: получатель магазин, ему платят ${new Set(I(x.r).map(y => y.s)).size} разных людей`; }
    else { hit(x, used.has(x.id) ? 15 : 72, 'сумма', text); if (!used.has(x.id) && !rings.flat().includes(x)) cases.push({ type: 'скачок суммы', txs: [x], dur: 0 }); }
  }
  // поддерживающие признаки
  for (const x of rows) {
    if (payroll.has(x.id) || gift.has(x.id)) continue;
    if (x.age < 30 && x.a >= 100000) hit(x, 10, 'новый счёт', `счёту ${x.age} дней, а сумма ${x.a.toLocaleString('ru')} ₸`);
    if (x.ch === 'atm' && x.a >= 100000) hit(x, 10, 'банкомат', 'крупная сумма ушла через банкомат');
  }
  const tx = rows.map(x => { const r = R.get(x.id); let s = 1; for (const h of r.why) s *= 1 - Math.min(h.w, 95) / 100; let score = Math.round(100 * (1 - s)); if (r.alibi) score = Math.min(score, 35); return { ...x, score, why: r.why.sort((a, b) => b.w - a.w), alibi: r.alibi }; });
  return { tx, cases, shop, payroll, gift };
}
