import fs from 'node:fs'; import { town } from './town2.mjs'; import { features } from './features.mjs';
const wide = process.argv[2] === 'wide', from = +process.argv[3], to = +process.argv[4]; const out = fs.createWriteStream(process.argv[5]);
for (let s = from; s <= to; s++) { const T = town(1000 + s, { wide }); const f = features(T); let b = ''; T.forEach((x, i) => { b += s + ',' + x.y + ',' + (x.k === 'цепочка' ? 1 : 0) + ',' + f[i].map(v => +v.toFixed(3)).join(',') + '\n'; }); out.write(b); }
out.end();
