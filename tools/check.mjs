// Честная проверка пса на выдуманных городах, где правильные ответы известны.
// Запуск: npm run check
import { analyze } from '../src/core/analyze.js';
import { SUSPICIOUS } from '../src/core/score.js';
import { Town } from '../src/fox/town.js';

const TOWNS = Number(process.argv[2] ?? 60);
const FIRST_SEED = 5000;

export function checkTowns(count, { firstSeed = FIRST_SEED, hard = false } = {}) {
  const result = { towns: count, transfers: 0, schemes: 0, found: 0, falseAlarms: 0, kinds: {}, traps: {}, misses: [], extras: [] };
  for (let i = 0; i < count; i++) {
    const town = new Town(firstSeed + i, { hard });
    result.transfers += town.rows.length;
    for (const row of analyze(town.rows).rows) {
      const kind = town.truth.get(row.id), alarm = row.risk.score >= SUSPICIOUS;
      if (kind) {
        const line = (result.kinds[kind] ??= { all: 0, found: 0 });
        line.all++;
        result.schemes++;
        if (alarm) { line.found++; result.found++; } else result.misses.push({ town: firstSeed + i, kind, row });
      } else if (alarm) {
        result.falseAlarms++;
        const trap = town.traps.get(row.id) ?? 'обычный перевод';
        result.traps[trap] = (result.traps[trap] ?? 0) + 1;
        result.extras.push({ town: firstSeed + i, trap, row });
      }
    }
  }
  result.recall = result.found / result.schemes;
  result.precision = result.found / (result.found + result.falseAlarms);
  return result;
}

if (process.argv[1]?.endsWith('check.mjs')) {
  show('Обычные мошенники', checkTowns(TOWNS));
  show('Осторожные мошенники: деньги лежат до двух суток', checkTowns(TOWNS, { hard: true }));
}

function show(title, result) {
  const percent = share => `${(share * 100).toFixed(1).replace('.', ',')}%`;
  console.log(`\n=== ${title}\nГородов: ${result.towns}, переводов: ${result.transfers}, из них подозрительных: ${result.schemes}`);
  console.log(`Нашёл: ${result.found} (${percent(result.recall)}). Ложных тревог: ${result.falseAlarms}. Точность тревог: ${percent(result.precision)}\n`);
  for (const [kind, line] of Object.entries(result.kinds)) console.log(`  ${kind.padEnd(14)} ${line.found} из ${line.all}`);
  console.log('На чём ошибся зря:', Object.keys(result.traps).length ? result.traps : 'ни на чём');
}
