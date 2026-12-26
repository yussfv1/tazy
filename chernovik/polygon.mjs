// «Полигон»: прячем новые схемы со случайными параметрами в обычный фон и смотрим, что находит движок.
import fs from 'node:fs';
import { parseCSV, analyze, CITY } from './engine.mjs';
const rows = parseCSV(fs.readFileSync(process.argv[2], 'utf8'));
const { L } = JSON.parse(fs.readFileSync('labels.json', 'utf8'));
const bg = rows.filter(r => !L[r.id]);
let seed = 20261227; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const U = (a, b) => a + (b - a) * rnd(), I = (a, b) => Math.floor(U(a, b + 1)), pick = a => a[Math.floor(rnd() * a.length)];
const MIN = 60000, H = 60 * MIN; const T0 = Date.UTC(2026, 10, 2), T1 = Date.UTC(2026, 10, 29);
const S = {}; bg.forEach(r => (S[r.s] ||= []).push(r));
const shops = analyze(bg).shop; const old = Object.keys(S).filter(a => S[a].length >= 3 && S[a][0].age > 180);
const med = a => { const b = S[a].map(x => x.a).sort((x, y) => x - y); return b[b.length >> 1]; };
const cityOf = a => S[a]?.[0]?.city || 'Актобе'; let nid = 0;
const tx = (t, s, r, a, ch, city, age) => ({ id: 'X' + String(++nid).padStart(5, '0'), t, ts: new Date(t).toISOString().slice(0, 19).replace('T', ' '), s, r, a, ch, city, age });
const fresh = () => 'NEW' + I(1000, 999999); const ageOf = a => S[a]?.[0]?.age ?? I(3, 40);
const dayT = () => { const d = T0 + I(0, 26) * 24 * H; return d + U(9, 20) * H; };
const cities = Object.keys(CITY);
export const make = {
  'цепочка': (p = {}) => { const hops = p.hops ?? I(3, 7), v = pick(old); let t = dayT(), a = p.amount ?? Math.round(U(200, 1200)) * 1000, s = v; const o = [];
    for (let k = 0; k < hops; k++) { const r = rnd() < 0.7 ? fresh() : pick(old); o.push(tx(t, s, r, a, k === hops - 1 ? 'atm' : 'mobile', pick(cities), k ? I(3, 40) : ageOf(s))); s = r; t += (p.delay ?? U(5, 80)) * MIN; a = Math.round(a * (1 - (p.fee ?? U(0.01, 0.08))) / 100) * 100; } return o; },
  'кольцо': () => { const n = I(3, 5), ac = []; while (ac.length < n) { const c = pick(old); if (!ac.includes(c)) ac.push(c); } let t = dayT(), a = I(120, 600) * 1000; return ac.map((s, k) => { const x = tx(t, s, ac[(k + 1) % n], a, 'web', cityOf(s), ageOf(s)); t += U(30, 1000) * MIN; a = Math.round(a * (1 - U(0, 0.03)) / 100) * 100; return x; }); },
  'ромб': () => { const v = pick(old), m = fresh(), end = fresh(), n = I(2, 4); let t = dayT(); const a = I(400, 1500) * 1000, o = [tx(t, v, m, a, 'web', cityOf(v), ageOf(v))]; const part = a * U(0.92, 0.98) / n; const mids = Array.from({ length: n }, fresh); mids.forEach(x => o.push(tx(t + U(5, 30) * MIN, m, x, Math.round(part * U(0.9, 1.05) / 100) * 100, 'mobile', 'Алматы', 12))); mids.forEach((x, i) => o.push(tx(o[i + 1].t + U(10, 60) * MIN, x, end, Math.round(o[i + 1].a * U(0.93, 0.99) / 100) * 100, 'mobile', 'Актобе', 14))); return o; },
  'сборщик': () => { const c = fresh(), n = I(6, 20); const t = dayT(); const o = []; const used = new Set(); while (used.size < n) used.add(pick(old)); [...used].forEach(v => o.push(tx(t + U(0, 36) * H, v, c, I(20, 100) * 500, 'mobile', cityOf(v), ageOf(v)))); o.sort((a, b) => a.t - b.t); const sum = o.reduce((s, x) => s + x.a, 0); o.push(tx(o.at(-1).t + U(0.3, 12) * H, c, fresh(), Math.round(sum * U(0.75, 0.98) / 100) * 100, 'mobile', 'Уральск', 9)); return o; },
  'дробление': () => { const T = pick([50000, 100000, 200000]), s = pick(old), r = rnd() < 0.5 ? fresh() : pick(old.filter(a => a !== s)); let t = dayT(); return Array.from({ length: I(3, 8) }, () => { const x = tx(t, s, r, Math.round(T * U(0.982, 0.999) / 100) * 100, 'mobile', cityOf(s), ageOf(s)); t += U(10, 90) * MIN; return x; }); },
  'ночная серия': () => { const s = pick(old), n = I(3, 8); let t = T0 + I(0, 26) * 24 * H + U(0.2, 4.5) * H; return Array.from({ length: n }, () => { const x = tx(t, s, pick(old.filter(a => a !== s)), I(200, 1500) * 100, 'mobile', cityOf(s), ageOf(s)); t += U(0.5, 25 / n) * MIN; return x; }); },
  'телепорт': () => { const s = pick(old), c = cityOf(s), far = pick(cities.filter(x => x !== c && !(c === 'Астана' && x === 'Караганда') && !(c === 'Караганда' && x === 'Астана'))); const t = dayT(), m = med(s), sh = [...shops]; return [tx(t, s, pick(sh), Math.round(m * U(0.5, 1.2) / 10) * 10, 'card', c, ageOf(s)), tx(t + U(10, 25) * MIN, s, pick(sh), Math.round(m * U(1.6, 4) / 10) * 10, 'card', far, ageOf(s))]; },
  'скачок': () => { const s = pick(old), m = med(s); return [tx(dayT(), s, pick(old.filter(a => a !== s)), Math.max(100000, Math.round(m * U(12, 40) / 1000) * 1000), pick(['mobile', 'card', 'web']), cityOf(s), ageOf(s))]; },
};
const traps = {
  'зарплата': () => { const s = 'ORG' + I(100, 999), n = I(10, 40); const t = dayT(); return Array.from({ length: n }, () => tx(t + U(0, 80) * MIN, s, pick(old), I(120, 450) * 1000, 'web', pick(cities), 1500)); },
  'подарок': () => { const r = pick(old), a = pick([2000, 3000, 5000, 10000]); const t = dayT(); const u = new Set(); const n = I(6, 20); while (u.size < n) u.add(pick(old)); return [...u].filter(v => v !== r).map(v => tx(t + U(0, 30) * H, v, r, a, 'mobile', cityOf(v), ageOf(v))); },
  'покупка': () => { const s = pick(old); return [tx(dayT(), s, pick([...shops]), I(400, 6000) * 1000, 'web', cityOf(s), ageOf(s))]; },
};
const sort = a => a.sort((x, y) => x.t - y.t);
const base = new Set(analyze(bg).tx.filter(x => x.score >= 70).map(x => x.id)); console.log('ложных тревог на чистом фоне:', base.size, 'из', bg.length);
if (process.argv[3] !== 'heat') {
  const N = 300; console.log(`\nНовые схемы, по ${N} случайных на тип:`);
  let P = 0, G = 0, X = 0;
  for (const k in make) { let found = 0, tot = 0, whole = 0, fp = 0; for (let i = 0; i < N; i++) { const g = make[k](); const A = analyze(sort([...bg, ...g])); const f = new Set(A.tx.filter(x => x.score >= 70).map(x => x.id)); const need = k === 'телепорт' ? [g[1]] : g; const h = need.filter(x => f.has(x.id)).length; found += h; tot += need.length; whole += h > 0; fp += [...f].filter(id => !base.has(id) && !g.some(x => x.id === id)).length; } P += found; G += tot; X += fp; console.log(`${k.padEnd(13)} операций найдено ${(100 * found / tot).toFixed(1)}%, схема замечена ${(100 * whole / N).toFixed(1)}%, лишних тревог на 300 файлов ${fp}`); }
  console.log(`итого найдено ${(100 * P / G).toFixed(1)}% операций, лишних тревог ${X} на ${N * Object.keys(make).length} файлов`);
  console.log('\nЛовушки:'); for (const k in traps) { let bad = 0, tot = 0; for (let i = 0; i < N; i++) { const g = traps[k](); const f = new Set(analyze(sort([...bg, ...g])).tx.filter(x => x.score >= 70).map(x => x.id)); bad += g.filter(x => f.has(x.id)).length; tot += g.length; } console.log(`${k.padEnd(13)} ошибочно помечено ${bad} из ${tot} (${(100 * bad / tot).toFixed(2)}%)`); }
} else {
  const delays = [10, 30, 60, 85, 120, 360, 1440, 4320], fees = [0.02, 0.05, 0.1, 0.15, 0.25, 0.4]; console.log('\nКарта слепых зон: доля цепочек, где движок увидел СЕТЬ (≥3 операций ≥70)'); console.log('комиссия\\пауза', delays.map(d => d < 60 ? d + 'м' : d < 1440 ? d / 60 + 'ч' : d / 1440 + 'д').join('\t'));
  for (const fee of fees) console.log((fee * 100) + '%\t\t' + delays.map(delay => { let ok = 0; for (let i = 0; i < 60; i++) { const g = make['цепочка']({ delay, fee, hops: 5, amount: 700000 }); const f = new Set(analyze(sort([...bg, ...g])).tx.filter(x => x.score >= 70).map(x => x.id)); ok += g.filter(x => f.has(x.id)).length >= 3; } return Math.round(100 * ok / 60) + '%'; }).join('\t'));
}
