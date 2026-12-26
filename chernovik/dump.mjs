import fs from 'node:fs'; import { town } from './town.mjs'; import { features, NAMES } from './features.mjs'; import { parseCSV, analyze } from './engine.mjs';
const X = [], y = [], g = [], kind = []; const nT = +process.argv[3] || 300; const t0 = Date.now();
for (let s = 1; s <= nT; s++) { const T = town(1000 + s); const f = features(T); T.forEach((x, i) => { X.push(f[i].map(v => +v.toFixed(3))); y.push(x.y); g.push(s); kind.push(x.k); }); }
const rows = parseCSV(fs.readFileSync(process.argv[2], 'utf8')); const { L, D } = JSON.parse(fs.readFileSync('labels.json', 'utf8'));
fs.writeFileSync('ml.json', JSON.stringify({ NAMES, X, y, g, kind, rX: features(rows).map(r => r.map(v => +v.toFixed(3))), rid: rows.map(r => r.id), rL: rows.map(r => L[r.id] || ''), rD: rows.map(r => D[r.id] || '') }));
console.log('городов', nT, 'операций', X.length, 'лис-операций', y.reduce((a, b) => a + b, 0), 'сек', (Date.now() - t0) / 1000);
// заодно: правила движка на выдуманных городах, которых он не видел
let tp = 0, fp = 0, pos = 0, n = 0; const by = {}, fk = {}; for (let s = 1; s <= 200; s++) { const T = town(50000 + s).map(x => ({ ...x, ts: '' })); const A = analyze(T); A.tx.forEach(x => { n++; const h = x.score >= 70; if (x.y) { pos++; (by[x.k] ||= [0, 0])[1]++; if (h) { tp++; by[x.k][0]++; } } else if (h) { fp++; fk[x.k] = (fk[x.k] || 0) + 1; } }); }
console.log('ПРАВИЛА на 200 новых городах: операций', n, 'найдено', (100 * tp / pos).toFixed(1) + '%', 'ложных', fp, '=', (100 * fp / n).toFixed(2) + '% операций, точность', (100 * tp / (tp + fp)).toFixed(1) + '%', '\n  по типам', Object.entries(by).map(([k, v]) => k + ' ' + (100 * v[0] / v[1]).toFixed(0) + '%').join(', '), '\n  ложные по типам', fk);
