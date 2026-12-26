import fs from 'node:fs';
import { parseCSV, analyze, km } from './engine.mjs';
const rows = parseCSV(fs.readFileSync(process.argv[2], 'utf8'));
// моя ручная разметка (не разметка жюри!)
const L = {};
const mark = (n, ids) => ids.forEach(i => L['T' + String(i).padStart(6, '0')] = n);
mark('цепочка', [433,435,437,438,552,554,555,556,558,619,622,623,626,743,744,748,749,750,921,922,923,924]);
mark('ромб', [803,804,805,806,808,809,810]);
mark('кольцо', [367,380,381,755,758,762,768]);
mark('дробление', [142,143,146,148,151,152,396,397,399,400,402,653,656,658,661,663]);
mark('ночная серия', [212,213,214,215,216,452,453,454,455,456,689,690,691,692,693]);
mark('телепорт', [800,181,386,583]);
mark('скачок', [315,365,507,569,753,904,927]);
const D = {};
for (const r of rows) {
  if (['ACC0126','ACC0089'].includes(r.r) || ['ACC0126','ACC0089'].includes(r.s)) L[r.id] = 'сборщик';
  if (['ACC0094','ACC0056','ACC0033'].includes(r.s)) D[r.id] = 'зарплата';
  if (r.r === 'ACC0058' && r.a === 5000) D[r.id] = 'подарок';
}
[277,357,868].forEach(i => D['T' + String(i).padStart(6, '0')] = 'покупка');
const pos = Object.keys(L).length;
console.log('моя разметка: подозрительных', pos, '| ловушек', Object.keys(D).length);

const t0 = performance.now(); const A = analyze(rows); const ms = performance.now() - t0;
const report = (name, flagged) => {
  const f = new Set(flagged), tp = [...f].filter(i => L[i]).length, trap = [...f].filter(i => D[i]).length;
  console.log(`${name}: тревог ${f.size}, верных ${tp}/${pos} (${(100*tp/pos).toFixed(0)}%), ложных ${f.size - tp}, из них ловушек ${trap}, точность ${(100*tp/f.size).toFixed(0)}%`);
  const miss = {}; for (const [i, k] of Object.entries(L)) if (!f.has(i)) miss[k] = (miss[k] || 0) + 1;
  console.log('   пропущено:', JSON.stringify(miss));
  return f;
};
const F = report(`TAZY черновик (${ms.toFixed(0)} мс)`, A.tx.filter(x => x.score >= 70).map(x => x.id));
console.log('   ложные:', A.tx.filter(x => x.score >= 70 && !L[x.id]).map(x => `${x.id} ${x.score} ${x.why.map(w => w.kind).join('+')}`));
console.log('   дел:', A.cases.length, JSON.stringify(A.cases.reduce((m, c) => (m[c.type] = (m[c.type] || 0) + 1, m), {})));
console.log('   магазинов', A.shop.size, 'зарплатных', A.payroll.size, 'подарков', A.gift.size);
const bins = [0, 0, 0]; A.tx.forEach(x => bins[x.score >= 70 ? 2 : x.score >= 40 ? 1 : 0]++); console.log('   уровни низкий/средний/высокий', bins);
console.log('   средний уровень:', A.tx.filter(x => x.score >= 40 && x.score < 70).map(x => `${x.id}:${x.score}:${x.why.map(w => w.kind).join('+')}`));

// Базовый вариант: шесть примеров из условия «как есть», тревога при любом срабатывании
const S = {}, Rr = {}; rows.forEach(r => { (S[r.s] ||= []).push(r); (Rr[r.r] ||= []).push(r); });
const med = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
const base = { сумма: [], ночь: [], серия: [], новый: [], транзит: [], много_входящих: [], порог: [] };
for (const r of rows) {
  const o = S[r.s].filter(x => x !== r).map(x => x.a);
  if (o.length >= 2 && r.a > 5 * med(o)) base.сумма.push(r.id);
  const h = new Date(r.t).getUTCHours(); if (h < 6) base.ночь.push(r.id);
  if (S[r.s].filter(x => Math.abs(x.t - r.t) <= 10 * 60000).length >= 3) base.серия.push(r.id);
  if (r.age < 30 && r.a > 50000) base.новый.push(r.id);
  if ((Rr[r.s] || []).some(i => r.t > i.t && r.t - i.t <= 3600000 && r.a >= 0.8 * i.a && r.a <= i.a)) base.транзит.push(r.id);
  if (new Set(Rr[r.r].filter(x => Math.abs(x.t - r.t) <= 24 * 3600000).map(x => x.s)).size >= 5) base.много_входящих.push(r.id);
  if ([50000, 100000].some(T => r.a < T && r.a >= T * 0.98)) base.порог.push(r.id);
}
console.log('\nправила по отдельности:'); for (const [k, v] of Object.entries(base)) report('  ' + k, v);
report('\nПравила из условия, любое сработало', [...new Set(Object.values(base).flat())]);
const cnt = {}; Object.values(base).flat().forEach(i => cnt[i] = (cnt[i] || 0) + 1);
report('Правила из условия, сработали ≥2', Object.keys(cnt).filter(i => cnt[i] >= 2));
fs.writeFileSync('labels.json', JSON.stringify({ L, D }));
console.log('\nтелепорты:'); A.cases.filter(c => c.type === 'телепорт').forEach(c => console.log(c.txs.map(x => `${x.id} ${x.ts} ${x.s} ${x.city} ${x.a}`).join(' -> '), Math.round(c.km) + ' км', Math.round(c.speed) + ' км/ч'));
console.log('\nсуммы по типам:'); const sums = {}; for (const r of rows) if (L[r.id]) (sums[L[r.id]] ||= [0, 0], sums[L[r.id]][0]++, sums[L[r.id]][1] += r.a); console.log(sums);
