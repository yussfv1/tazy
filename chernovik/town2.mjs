// Выдуманный город: счета, обычная жизнь, ловушки и «лисы» (схемы). Настоящий файл здесь НЕ используется.
import { CITY } from './engine.mjs';
const MIN = 60000, H = 60 * MIN, D = 24 * H, T0 = Date.UTC(2025, 2, 1); const cities = Object.keys(CITY);
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function town(seed, { foxes = 6, trapsOn = true, days = 30, wide = false } = {}) {
  const r = rng(seed), U = (a, b) => a + (b - a) * r(), I = (a, b) => Math.floor(U(a, b + 1)), pick = a => a[Math.floor(r() * a.length)];
  const N = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); const LN = (m, s) => m * Math.exp(s * N());
  const nPpl = I(120, 260), nShop = I(8, 22); let id = 0, acc = 0; const newAcc = age => ({ a: 'Z' + String(++acc).padStart(4, '0'), age, city: pick(cities), med: LN(9000, 0.5) });
  const ppl = Array.from({ length: nPpl }, () => newAcc(r() < 0.06 ? I(3, 40) : Math.round(LN(700, 0.8)) + 40)); const shops = Array.from({ length: nShop }, () => newAcc(1000));
  ppl.forEach(p => { p.friends = Array.from({ length: I(1, 5) }, () => pick(ppl)).filter(q => q !== p); p.shops = Array.from({ length: I(2, 6) }, () => pick(shops)); p.rate = LN(4.5, 0.6); });
  const tx = []; const add = (t, s, q, a, ch, city, y = 0, k = 'обычная') => { const o = { id: 'S' + String(++id).padStart(6, '0'), t: Math.round(t / 1000) * 1000, s: s.a, r: q.a, a: Math.max(500, Math.round(a)), ch, city, age: Math.max(1, Math.round(s.age + (t - T0) / D)), y, k }; tx.push(o); return o; };
  const hour = () => { const x = r(); return x < 0.05 ? U(0, 6) : x < 0.12 ? U(6, 9) : x < 0.95 ? U(9, 21.5) : U(21.5, 24); }; const rnd500 = a => Math.max(500, Math.round(a / 500) * 500), rnd100 = a => Math.round(a / 100) * 100;
  for (const p of ppl) { const n = Math.max(1, Math.round(p.rate * U(0.5, 1.6))); const ts = Array.from({ length: n }, () => T0 + I(0, days - 1) * D + hour() * H).sort((a, b) => a - b);
    let prev = -1e15, city = p.city; for (const t of ts) { if (r() < 0.02 && t - prev > 12 * H) city = pick(cities); else if (t - prev > 12 * H) city = p.city; prev = t;
      if (r() < 0.42) add(t, p, pick(p.shops), Math.round(LN(p.med, 0.7) / 10) * 10, pick(['card', 'card', 'mobile', 'mobile', 'web']), city); else add(t, p, p.friends.length && r() < 0.8 ? pick(p.friends) : pick(ppl.filter(q => q !== p)), (r() < 0.8 ? rnd500 : rnd100)(LN(p.med, 0.8)), pick(['mobile', 'mobile', 'mobile', 'card', 'web', 'atm']), city); } }
  const old = ppl.filter(p => p.age > 60), dayT = (a = 8.5, b = 21) => T0 + I(1, days - 3) * D + U(a, b) * H;
  if (trapsOn) { for (let k = I(1, 4); k--;) { const org = newAcc(I(400, 3000)), t = dayT(9, 16), n = I(8, 40), base = U(90, 300) * 1000; for (let i = 0; i < n; i++) add(t + U(0, 90) * MIN, org, pick(ppl), rnd500(base * U(0.8, 1.9)), 'web', org.city, 0, 'зарплата'); }
    for (let k = I(0, 2); k--;) { const q = pick(old), t = dayT(), a = pick([1000, 2000, 3000, 5000, 10000]); const u = new Set(); while (u.size < I(6, 18)) u.add(pick(ppl)); u.delete(q); for (const p of u) add(t + U(0, 30) * H, p, q, a, 'mobile', p.city, 0, 'подарок'); }
    for (let k = I(1, 5); k--;) { const p = pick(old); add(dayT(), p, pick(shops), U(300, 5000) * 1000, pick(['card', 'web']), p.city, 0, 'покупка'); }
    for (let k = I(0, 3); k--;) { const p = pick(old), q = pick(ppl); add(dayT(), p, q, rnd500(p.med * U(3, 7)), 'mobile', p.city, 0, 'долг другу'); } }
  const mule = () => r() < 0.75 ? (() => { const m = newAcc(I(2, 45)); return m; })() : pick(ppl);
  const F = {
    'цепочка': () => { let s = pick(old), t = dayT(), a = (wide ? I(60, 1500) : I(150, 1500)) * 1000; const n = I(3, 7); for (let k = 0; k < n; k++) { const q = mule(); add(t, s, q, a, k === n - 1 && r() < .7 ? 'atm' : 'mobile', r() < .5 ? s.city : pick(cities), 1, 'цепочка'); s = q; t += (wide ? 4 * Math.pow(700, r()) : U(4, 90)) * MIN; a = rnd100(a * (1 - (wide ? U(.005, .28) : U(.005, .12)))); } },
    'кольцо': () => { const n = I(3, 5), ac = []; while (ac.length < n) { const c = pick(old); if (!ac.includes(c)) ac.push(c); } let t = dayT(), a = I(90, 700) * 1000; ac.forEach((s, k) => { add(t, s, ac[(k + 1) % n], a, pick(['web', 'mobile']), s.city, 1, 'кольцо'); t += U(15, 900) * MIN; a = rnd100(a * (1 - U(0, .04))); }); },
    'ромб': () => { const v = pick(old), m = mule(), e = mule(), n = I(2, 5), t = dayT(), a = I(300, 1800) * 1000; add(t, v, m, a, 'web', v.city, 1, 'ромб'); const part = a * U(.9, .99) / n; for (let i = 0; i < n; i++) { const q = mule(), t1 = t + U(4, 40) * MIN, b = rnd100(part * U(.85, 1.1)); add(t1, m, q, b, 'mobile', pick(cities), 1, 'ромб'); add(t1 + U(5, 70) * MIN, q, e, rnd100(b * U(.9, .99)), 'mobile', pick(cities), 1, 'ромб'); } },
    'сборщик': () => { const c = mule(), n = I(6, 22), t = dayT(); const u = new Set(); while (u.size < n) u.add(pick(ppl)); u.delete(c); let sum = 0, last = 0; for (const p of u) { const a = rnd500(U(8, 60) * 1000), tt = t + U(0, 40) * H; add(tt, p, c, a, 'mobile', p.city, 1, 'сборщик'); sum += a; last = Math.max(last, tt); } add(last + U(.2, 16) * H, c, mule(), rnd100(sum * U(.72, .99)), pick(['mobile', 'atm']), pick(cities), 1, 'сборщик'); },
    'дробление': () => { const T = pick([50000, 100000, 200000, 300000]), s = pick(ppl), q = mule(); let t = dayT(8.5, 14); for (let k = I(3, 9); k--;) { add(t, s, q, rnd100(T * U(.975, .999)), 'mobile', s.city, 1, 'дробление'); t += U(5, 90) * MIN; } },
    'ночная серия': () => { const s = pick(old), n = I(4, 9); let t = T0 + I(1, days - 3) * D + U(.2, 4.6) * H; for (let k = 0; k < n; k++) { add(t, s, pick(ppl.filter(q => q !== s)), rnd100(s.med * U(1.5, 12)), 'mobile', s.city, 1, 'ночная серия'); t += U(.5, 6) * MIN; } },
    'телепорт': () => { const s = pick(old), c2 = pick(cities.filter(c => c !== s.city && !(['Астана', 'Караганда'].includes(c) && ['Астана', 'Караганда'].includes(s.city)))), t = dayT(); add(t, s, pick(shops), rnd100(s.med * U(.4, 1.2)), 'card', s.city, 0, 'до телепорта'); add(t + U(8, 40) * MIN, s, pick(shops), rnd100(s.med * U(1.2, 4)), 'card', c2, 1, 'телепорт'); },
    'скачок': () => { const s = pick(old); add(dayT(), s, pick(ppl.filter(q => q !== s)), Math.max(100000, rnd500(s.med * U(10, 45))), pick(['mobile', 'card', 'web']), s.city, 1, 'скачок'); },
  };
  const kinds = Object.keys(F); for (let i = 0; i < foxes; i++) F[pick(kinds)](); for (const k of kinds) if (r() < 0.6) F[k]();
  return tx.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
}
