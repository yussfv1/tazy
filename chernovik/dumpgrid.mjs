import fs from 'node:fs'; import { parseCSV, analyze } from './engine.mjs'; import { make } from './polygon_lib.mjs'; import { features } from './features.mjs';
const rows = parseCSV(fs.readFileSync('transactions.csv', 'utf8')); const { L } = JSON.parse(fs.readFileSync('labels.json', 'utf8')); const bg = rows.filter(r => !L[r.id]);
const delays = [10, 30, 60, 85, 120, 360, 1440, 4320], fees = [0.02, 0.05, 0.1, 0.15, 0.25, 0.4]; const amount = +process.argv[2], N = 40; let o = '';
fees.forEach((fee, fi) => delays.forEach((delay, di) => { for (let i = 0; i < N; i++) { const g = make['цепочка']({ delay, fee, hops: 5, amount }); const ids = new Set(g.map(x => x.id)); const all = [...bg, ...g].sort((x, y) => x.t - y.t); const f = features(all); const A = analyze(all); all.forEach((x, j) => { if (ids.has(x.id)) o += [fi, di, i, A.tx[j].score, ...f[j].map(v => +v.toFixed(3))].join(',') + '\n'; }); } }));
fs.writeFileSync(`grid_${amount}.csv`, o);
