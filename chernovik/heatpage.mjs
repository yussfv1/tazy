import fs from 'node:fs'; import vm from 'node:vm';
const code = ['data.js', 'nets.js', 'engine.js'].map(f => fs.readFileSync('page/' + f, 'utf8')).join('\n') + '\n;globalThis.X={hunt};'; const ctx = vm.createContext({ performance }); vm.runInContext(code, ctx); const { hunt } = ctx.X;
const D = [10, 30, 60, 85, 120, 360, 1440, 4320], F = [.02, .05, .1, .15, .25, .4], fi = +process.argv[2], N = +process.argv[3]; const o = { rule: [], before: [], after: [], wrong: { rule: 0, before: 0, after: 0 }, files: 0 };
D.forEach(d => { const c = { rule: 0, before: 0, after: 0 }; for (let i = 0; i < N; i++) { const h = hunt(d, F[fi], 5, 90000); o.files++; for (const k in c) { c[k] += h.out[k].steps.filter(Boolean).length >= 4; o.wrong[k] += h.out[k].wrong; } } for (const k in c) o[k].push(Math.round(100 * c[k] / N)); });
fs.writeFileSync('hp_' + fi + '.json', JSON.stringify(o));
