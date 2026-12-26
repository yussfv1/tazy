import fs from 'node:fs';
import { parseCSV, analyze } from './engine.mjs';
const rows = parseCSV(fs.readFileSync(process.argv[2], 'utf8'));
const { L, D } = JSON.parse(fs.readFileSync('labels.json', 'utf8'));
const A = analyze(rows);
const M = 60000;
console.log('=== шаги цепочек: ожидание и доля');
const chains = A.cases.filter(c => c.type === 'цепочка' || c.type === 'ромб');
const steps = [];
chains.forEach((c, k) => {
  for (const x of c.txs) for (const o of c.txs) if (o.s === x.r && o.t > x.t) {
    const sibs = c.txs.filter(y => y.s === o.s && y.t > x.t); const sum = sibs.reduce((s, y) => s + y.a, 0);
    if (sibs[0] === o) steps.push({ k, w: (o.t - x.t) / M, q: sum / x.a, x, o, split: sibs.length > 1 });
  }
});
steps.forEach(s => console.log(`сеть ${s.k + 1}: ${s.x.r} ждал ${s.w.toFixed(0)} мин, передал ${(100 * s.q).toFixed(1)}%${s.split ? ' (раздробил)' : ''} ${s.o.ch}`));
const lin = steps;
const mean = a => a.reduce((s, x) => s + x, 0) / a.length, sd = a => Math.sqrt(mean(a.map(x => (x - mean(a)) ** 2)));
console.log('ожидание: среднее', mean(lin.map(s => s.w)).toFixed(1), 'мин, разброс', Math.min(...lin.map(s => s.w)).toFixed(0), '–', Math.max(...lin.map(s => s.w)).toFixed(0), '| доля:', (100 * mean(lin.map(s => s.q))).toFixed(1) + '%', (100 * Math.min(...lin.map(s => s.q))).toFixed(1), '–', (100 * Math.max(...lin.map(s => s.q))).toFixed(1));
// прогноз с исключением: обучаемся на остальных сетях, предсказываем эту
let okW = 0, okQ = 0, both = 0, errA = [], errW = [];
for (const s of lin) {
  const tr = lin.filter(y => y.k !== s.k), mw = mean(tr.map(y => y.w)), sw = sd(tr.map(y => y.w)), mq = mean(tr.map(y => y.q)), sq = sd(tr.map(y => y.q));
  const w = Math.abs(s.w - mw) <= 2 * sw, q = Math.abs(s.q - mq) <= 2 * sq; okW += w; okQ += q; both += w && q;
  errA.push(Math.abs(s.q - mq)); errW.push(Math.abs(s.w - mw));
}
console.log(`прогноз (сеть исключена из обучения), шагов ${lin.length}: попал по времени ${okW}, по сумме ${okQ}, по обоим ${both}; средняя ошибка суммы ${(100 * mean(errA)).toFixed(1)}%, времени ${mean(errW).toFixed(1)} мин`);

console.log('\n=== обычные люди: сколько ждут деньги на счёте (входящий ≥15 000 → первый исходящий человеку)');
const inc = {}, out = {}; rows.forEach(r => { (inc[r.r] ||= []).push(r); (out[r.s] ||= []).push(r); });
const waits = []; for (const a in inc) for (const i of inc[a]) if (!L[i.id] && i.a >= 15000) { const o = (out[a] || []).find(y => y.t > i.t); if (o) waits.push((o.t - i.t) / M / 60); }
waits.sort((a, b) => a - b); console.log('n', waits.length, 'медиана часов', waits[waits.length >> 1].toFixed(1), 'меньше 1 ч:', waits.filter(w => w < 1).length, 'меньше 1.5 ч', waits.filter(w => w < 1.5).length);

console.log('\n=== хвост суммы (не кратна 500), переводы между людьми');
const p2p = rows.filter(r => !A.shop.has(r.r)); const tail = p2p.filter(r => r.a % 500 !== 0);
console.log('переводов людям', p2p.length, '| с хвостом', tail.length, '| из них подозрительных по моей разметке', tail.filter(r => L[r.id]).length, '| обычных', tail.filter(r => !L[r.id]).map(r => r.id));

console.log('\n=== повторные жертвы: счёт в начале двух и более схем');
const start = {}; for (const c of A.cases) for (const s of new Set(c.type === 'сборщик' ? c.txs.slice(0, -1).map(x => x.s) : [c.txs[0].s])) (start[s] ||= []).push(c);
for (const a in start) if (start[a].length > 1) console.log(a, start[a].map(c => `${c.type} ${c.txs.find(x => x.s === a)?.ts} ${c.txs.filter(x => x.s === a).reduce((s, x) => s + x.a, 0)}`));
console.log('\n=== перекрёстки: счёт участвует в двух и более делах (в любой роли)');
const inCase = {}; A.cases.forEach((c, i) => new Set(c.txs.flatMap(x => [x.s, x.r])).forEach(a => (inCase[a] ||= new Set()).add(i)));
for (const a in inCase) if (inCase[a].size > 1 && !A.shop.has(a)) console.log(a, [...inCase[a]].map(i => A.cases[i].type + '#' + i).join(', '));
