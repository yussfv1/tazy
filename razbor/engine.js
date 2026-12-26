// Черновой движок: правила, признаки для нейросети и «лиса». Работает прямо в браузере, без сервера.
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, T0 = Date.UTC(2026, 10, 1);
const CITY = { 'Актобе': [50.2839, 57.1670], 'Алматы': [43.2380, 76.9450], 'Астана': [51.1605, 71.4704], 'Шымкент': [42.3417, 69.5901], 'Караганда': [49.8047, 73.1094], 'Атырау': [47.0945, 51.9238], 'Уральск': [51.2333, 51.3667] };
const CITIES = Object.keys(CITY), CHANNELS = ['mobile', 'card', 'web', 'atm'];
const pad4 = n => 'ACC' + String(n).padStart(4, '0');
const BGR = BG.split(';').map((l, i) => { const v = l.split(',').map(Number); return { id: 'B' + i, t: T0 + v[0] * 1000, s: pad4(v[1]), r: pad4(v[2]), a: v[3], ch: CHANNELS[v[4]], city: CITIES[v[5]], age: v[6] }; });

function km(a, b) {
  const A = CITY[a], B = CITY[b]; if (!A || !B) return 0;
  const r = Math.PI / 180, x = (B[0] - A[0]) * r, y = (B[1] - A[1]) * r;
  const h = Math.pow(Math.sin(x / 2), 2) + Math.cos(A[0] * r) * Math.cos(B[0] * r) * Math.pow(Math.sin(y / 2), 2);
  return 12742 * Math.asin(Math.sqrt(h));
}
const median = a => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const hourOf = t => new Date(t).getUTCHours();
const group = (rows, k) => { const m = new Map(); for (const x of rows) { const l = m.get(x[k]); if (l) l.push(x); else m.set(x[k], [x]); } return m; };
const THR = [50000, 100000, 200000, 300000, 500000, 1000000];

// Правила: оценка 0–100 для каждого перевода
function rules(rows) {
  const out = group(rows, 's'), inc = group(rows, 'r'), O = a => out.get(a) || [], I = a => inc.get(a) || [];
  const shop = new Set([...inc.keys()].filter(a => !O(a).length && new Set(I(a).map(x => x.s)).size >= 8 && new Set(I(a).map(x => Math.floor(x.t / DAY))).size >= 7));
  const miss = new Map(rows.map(x => [x.id, 1])), calm = new Set(), used = new Set(), ringIds = new Set();
  const hit = (x, w) => miss.set(x.id, miss.get(x.id) * (1 - w / 100));
  const p2p = rows.filter(x => !shop.has(x.r)).map(x => x.a).sort((a, b) => a - b), bigSum = p2p[Math.floor(p2p.length * .75)] * 8;
  // зарплата: много получателей за два часа, днём, со старого счёта, который сам ничего не получает
  const pay = new Set();
  for (const [a, l] of out) if (!I(a).length) for (const f of l) {
    const w = l.filter(x => x.t >= f.t && x.t <= f.t + 2 * HOUR);
    if (new Set(w.map(x => x.r)).size >= 8 && f.age > 180 && w.every(x => hourOf(x.t) >= 8 && hourOf(x.t) < 20)) w.forEach(x => pay.add(x.id));
  }
  // транзит: пришло и не меньше 80% ушло человеку за 90 минут
  const link = new Map();
  for (const a of inc.keys()) for (const i of I(a)) {
    if (i.a < 60000 || pay.has(i.id)) continue;
    const next = O(a).filter(o => o.t > i.t && o.t - i.t <= 90 * MIN && !shop.has(o.r)), one = next.find(o => o.a >= i.a * .8 && o.a <= i.a);
    if (one) { link.set(i.id, [one]); continue; }
    const sum = next.reduce((s, o) => s + o.a, 0); if (next.length >= 2 && sum >= i.a * .8 && sum <= i.a) link.set(i.id, next);
  }
  // кольцо: деньги вернулись к началу
  const rings = [], walk = p => {
    const e = p[p.length - 1]; if (e.r === p[0].s && p.length >= 3) { rings.push([...p]); return; } if (p.length >= 6) return;
    for (const o of O(e.r)) if (o.t > e.t && o.t - p[0].t <= 3 * DAY && o.a <= e.a && o.a >= e.a * .9 && !p.some(q => q.s === o.r && q !== p[0])) walk([...p, o]);
  };
  for (const x of rows) if (x.a >= 60000 && !pay.has(x.id)) walk([x]);
  rings.flat().forEach(x => { if (!ringIds.has(x.id)) { ringIds.add(x.id); used.add(x.id); hit(x, 80); } });
  // цепочка и ромб
  const byId = new Map(rows.map(x => [x.id, x])), hasPrev = new Set([...link.values()].flat().map(x => x.id));
  for (const x of rows) if (link.has(x.id) && !hasPrev.has(x.id) && !ringIds.has(x.id)) {
    const seen = new Set([x.id]), q = [x.id]; while (q.length) for (const n of link.get(q.shift()) || []) if (!seen.has(n.id)) { seen.add(n.id); q.push(n.id); }
    for (const id of seen) { if (seen.size >= 3) used.add(id); hit(byId.get(id), seen.size >= 3 ? 80 : 25); }
  }
  // ночная серия
  for (const l of out.values()) { const n = l.filter(x => (hourOf(x.t) >= 23 || hourOf(x.t) < 6) && !shop.has(x.r)); for (const f of n) { const w = n.filter(x => x.t >= f.t && x.t <= f.t + 30 * MIN); if (w.length >= 3 && new Set(w.map(x => x.r)).size >= 3 && !w.some(x => used.has(x.id))) w.forEach(x => { used.add(x.id); hit(x, 75); }); } }
  // сборщик или подарок
  const gift = new Set();
  for (const a of inc.keys()) if (!shop.has(a)) { const l = I(a).filter(x => !pay.has(x.id)); for (const f of l) {
    const w = l.filter(x => x.t >= f.t && x.t <= f.t + 48 * HOUR); if (new Set(w.map(x => x.s)).size < 5 || w.some(x => used.has(x.id) || gift.has(x.id))) continue;
    const sum = w.reduce((s, x) => s + x.a, 0), e = w[w.length - 1], drain = O(a).find(o => o.t > e.t && o.t - e.t <= DAY && o.a >= sum * .7 && o.a <= sum * 1.02);
    if (drain) [...w, drain].forEach(x => { used.add(x.id); hit(x, 75); }); else if (new Set(w.map(x => x.a)).size <= 2) w.forEach(x => { gift.add(x.id); calm.add(x.id); }); else w.forEach(x => hit(x, 15));
  } }
  // дробление под порог
  for (const l of out.values()) for (const w of group(l.filter(x => THR.some(T => x.a < T && x.a >= T * .98)), 'r').values()) if (w.length >= 3 && w[w.length - 1].t - w[0].t <= DAY) w.forEach(x => { used.add(x.id); hit(x, 80); });
  for (const l of out.values()) l.forEach((x, i) => {
    const o = l.filter(y => y !== x).map(y => y.a), m = median(o), p = l[i - 1];
    if (p) { const d = km(p.city, x.city), h = (x.t - p.t) / HOUR; if (d > 0 && d / h > 1000) { hit(x, 66); if (x.a > m * 1.5) hit(x, 20); hit(p, 35); } }
    if (pay.has(x.id)) { calm.add(x.id); return; }
    if (x.a >= 100000 && (o.length >= 2 ? x.a / m >= 10 : x.a >= bigSum)) { if (shop.has(x.r)) { hit(x, 35); calm.add(x.id); } else hit(x, used.has(x.id) ? 15 : 72); }
    else if (o.length >= 2 && x.a / m >= 5 && x.a >= 40000 && !shop.has(x.r)) hit(x, 40);
  });
  for (const x of rows) if (!pay.has(x.id) && !gift.has(x.id) && x.a >= 100000) { if (x.age < 30) hit(x, 10); if (x.ch === 'atm') hit(x, 10); }
  return rows.map(x => { const s = Math.round(100 * (1 - miss.get(x.id))); return calm.has(x.id) ? Math.min(s, 35) : s; });
}

// 24 признака для нейросети
function features(rows) {
  const out = group(rows, 's'), inc = group(rows, 'r'), o = a => out.get(a) || [], i = a => inc.get(a) || [];
  const shop = new Map([...inc.keys()].map(a => [a, !o(a).length && new Set(i(a).map(x => x.s)).size >= 8 && new Set(i(a).map(x => Math.floor(x.t / DAY))).size >= 6 ? 1 : 0]));
  const near = a => THR.some(T => a < T && a >= T * .97);
  const speed = (a, b) => { if (!a || !b) return 0; const d = km(a.city, b.city), h = Math.abs(b.t - a.t) / HOUR; return d > 0 ? Math.min(20, Math.log2(1 + d / Math.max(h, .02) / 100)) : 0; };
  const F = rows.map(x => {
    const mine = o(x.s), oth = mine.filter(y => y !== x).map(y => y.a), m = median(oth), toMan = !shop.get(x.r), k = mine.indexOf(x);
    const ser = mine.filter(y => Math.abs(y.t - x.t) <= 30 * MIN && !shop.get(y.r)), win = i(x.r).filter(y => Math.abs(y.t - x.t) <= 48 * HOUR), sum = win.reduce((s, y) => s + y.a, 0), last = Math.max(...win.map(y => y.t));
    const drain = Math.min(1.2, Math.max(0, ...o(x.r).filter(y => y.t > x.t && y.t - last <= DAY).map(y => y.a)) / sum);
    const nx = o(x.r).filter(y => y.t > x.t && y.t - x.t <= 3 * DAY && y.a >= x.a * .7 && y.a <= x.a && !shop.get(y.r)), pv = i(x.s).filter(y => y.t < x.t && x.t - y.t <= 3 * DAY && x.a >= y.a * .7 && x.a <= y.a);
    const sp = o(x.r).filter(y => y.t > x.t && y.t - x.t <= 90 * MIN && !shop.get(y.r)), spS = sp.reduce((s, y) => s + y.a, 0) / x.a, rAge = o(x.r)[0] && o(x.r)[0].age, h = hourOf(x.t), two = mine.filter(y => Math.abs(y.t - x.t) <= 2 * HOUR);
    return [Math.log10(x.a), oth.length ? Math.min(8, Math.log2(Math.max(.1, x.a / m))) : 0, oth.length < 2 ? 1 : 0, h < 6 || h >= 23 ? 1 : 0, Math.min(10, ser.length), Math.min(10, new Set(ser.map(y => y.r)).size), toMan ? 0 : 1, toMan ? Math.min(20, new Set(win.map(y => y.s)).size) : 0,
      win.length > 3 ? win.filter(y => y.a === x.a).length / win.length : 0, toMan && win.length ? (drain > 1.1 ? 0 : drain) : 0, toMan && nx.length ? 1 : 0, nx.length ? Math.log10(1 + (nx[0].t - x.t) / MIN) : 4, pv.length ? 1 : 0, pv.length ? Math.log10(1 + (x.t - pv[pv.length - 1].t) / MIN) : 4, 0,
      toMan && near(x.a) ? Math.min(8, mine.filter(y => y.r === x.r && near(y.a) && Math.abs(y.t - x.t) <= DAY).length) : 0, speed(mine[k - 1], x), speed(x, mine[k + 1]), Math.log10(x.age + 1), rAge ? Math.log10(rAge + 1) : 2, x.ch === 'atm' ? 1 : 0, Math.min(20, new Set(two.map(y => y.r)).size), i(x.s).length ? 0 : 1, sp.length >= 2 && spS >= .7 && spS <= 1 ? 1 : 0];
  });
  const ring = new Set(), walk = p => { const l = p[p.length - 1]; if (l.r === p[0].s && p.length >= 3) { p.forEach(q => ring.add(q.id)); return; } if (p.length >= 6) return; for (const z of o(l.r)) if (z.t > l.t && z.t - p[0].t <= 3 * DAY && z.a <= l.a && z.a >= l.a * .88 && !p.some(q => q.s === z.r && q !== p[0])) walk([...p, z]); };
  rows.forEach(x => { if (x.a >= 50000) walk([x]); }); rows.forEach((x, j) => { if (ring.has(x.id)) F[j][14] = 1; });
  return F;
}
// прямой проход: 24 → 32 → 16 → 1
function nose(n, f) {
  let v = f.map((x, i) => Math.max(-6, Math.min(6, (x - n.mu[i]) / n.sd[i])));
  n.L.forEach((M, k) => { const b = M[M.length - 1]; v = M.slice(0, -1).map((w, i) => { let s = b[i]; for (let j = 0; j < w.length; j++) s += w[j] * v[j]; return k < 2 ? Math.max(0, s) : s; }); });
  return 1 / (1 + Math.exp(-v[0]));
}

// Лиса: новая цепочка со случайной жертвой, днём и посредниками
const HOME = group(BGR, 's'), OLD = [...HOME.keys()].filter(a => HOME.get(a).length >= 3 && HOME.get(a)[0].age > 180);
function fox(delay, fee, hops, amount) {
  const U = (a, b) => a + (b - a) * Math.random(), pick = l => l[Math.floor(Math.random() * l.length)], ageOf = a => HOME.has(a) ? HOME.get(a)[0].age : Math.round(U(3, 40));
  let t = Date.UTC(2026, 10, 2) + Math.floor(U(0, 25)) * DAY + U(9, 20) * HOUR, a = amount, s = pick(OLD); const o = [];
  for (let k = 0; k < hops; k++) { const r = Math.random() < .7 ? 'NEW' + Math.floor(U(1000, 9999)) + k : pick(OLD); o.push({ id: 'F' + k, t: Math.round(t / 1000) * 1000, s, r, a, ch: k === hops - 1 ? 'atm' : 'mobile', city: pick(CITIES), age: ageOf(s) }); s = r; t += delay * MIN; a = Math.round(a * (1 - fee) / 100) * 100; }
  return o;
}
function hunt(delay, fee, hops, amount) {
  const g = fox(delay, fee, hops, amount), t1 = performance.now(), all = [...BGR, ...g].sort((x, y) => x.t - y.t || (x.id < y.id ? -1 : 1)), F = features(all), S = rules(all);
  const res = { rule: S.map(v => v >= 70), before: F.map(f => nose(NETS.before, f) >= .7), after: F.map(f => nose(NETS.after, f) >= .7) }, out = {};
  for (const k in res) out[k] = { steps: g.map(x => res[k][all.indexOf(x)]), wrong: res[k].filter((v, i) => v && all[i].id[0] === 'B').length };
  return { g, out, ms: performance.now() - t1, n: all.length };
}
