// Живой режим: движок видит только прошлое. Когда впервые звучит тревога и сколько ещё можно спасти.
import fs from 'node:fs';
import { parseCSV, analyze } from './engine.mjs';
const rows = parseCSV(fs.readFileSync(process.argv[2], 'utf8'));
const { L } = JSON.parse(fs.readFileSync('labels.json', 'utf8'));
const full = analyze(rows);
const first = new Map(); // id операции -> время первой тревоги >=70 по ней
const falseLive = new Set();
for (let i = 0; i < rows.length; i++) {
  const A = analyze(rows.slice(0, i + 1));
  for (const x of A.tx) if (x.score >= 70) { if (!first.has(x.id)) first.set(x.id, rows[i].t); if (!L[x.id]) falseLive.add(x.id); }
}
console.log('ложные тревоги в живом режиме:', falseLive.size, [...falseLive].map(id => { const x = full.tx.find(y => y.id === id); return `${id} ${x.s}->${x.r} ${x.a} ${x.ch}`; }));
const M = 60000; const f = t => new Date(t).toISOString().slice(5, 16).replace('T', ' ');
let saved = 0, lost = 0;
for (const c of full.cases) {
  const a = Math.min(...c.txs.map(x => first.get(x.id) ?? Infinity));
  if (a === Infinity) { console.log(c.type, 'нет тревоги'); continue; }
  const last = c.txs.at(-1).t, before = c.txs.filter(x => x.t <= a), after = c.txs.filter(x => x.t > a);
  // спасаемо = сколько денег схемы ещё не дошло до последней операции к моменту тревоги
  let could = 0;
  if (['цепочка', 'ромб', 'кольцо'].includes(c.type) && after.length) could = before.at(-1).a;
  if (c.type === 'ромб' && after.length) could = c.txs.slice(1, 4).reduce((s, x) => s + x.a, 0);
  if (c.type === 'сборщик' && after.length) could = c.txs.at(-1).a;
  if (['дробление', 'ночная серия'].includes(c.type)) could = after.reduce((s, x) => s + x.a, 0);
  saved += could; lost += c.txs[0].a;
  console.log(`${c.type.padEnd(13)} старт ${f(c.txs[0].t)} | тревога ${f(a)} (операция ${before.length}/${c.txs.length}) | конец ${f(last)} | запас ${Math.round((last - a) / M)} мин | ещё можно спасти ${could.toLocaleString('ru')} ₸`);
}
console.log('всего можно было спасти', saved.toLocaleString('ru'));
