// Большой файл: за сколько секунд он читается и разбирается.
// В npm test не входит: время зависит от компьютера. Запуск: node tests/speed.mjs 100000
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { analyze } from '../src/core/analyze.js';
import { COLUMNS, readTransactions } from '../src/core/csv.js';
import { decodeFile } from '../src/core/table.js';
import { number, stamp } from '../src/core/words.js';
import { Town } from '../src/fox/town.js';

const COUNT = Number(process.argv[2] ?? 100_000);
const path = join(tmpdir(), `tazy-${COUNT}.csv`);

/** Складываем выдуманные города вместе, пока не наберём нужное число переводов. */
function bigFile(count) {
  const lines = [COLUMNS.map(column => column.key).join(',')];
  for (let seed = 1; lines.length <= count; seed++) {
    for (const row of new Town(seed).rows) {
      if (lines.length > count) break;
      const id = `T${String(lines.length).padStart(7, '0')}`;
      lines.push(
        [
          id, stamp(row.time), `${seed}-${row.from}`, `${seed}-${row.to}`, row.amount, row.channel, row.city, row.age,
        ].join(','));
    }
  }
  return lines.join('\n') + '\n';
}

function measure(name, action) {
  const start = performance.now(), result = action();
  console.log(`${name}: ${((performance.now() - start) / 1000).toFixed(2).replace('.', ',')} с`);
  return result;
}

writeFileSync(path, bigFile(COUNT));
console.log(`Файл: ${path}, ${(statSync(path).size / 1e6).toFixed(1).replace('.', ',')} МБ`);
const { rows, problemCount, error } = measure('Чтение', () => readTransactions(decodeFile(readFileSync(path))));
if (error) throw new Error(error);
const { summary } = measure('Разбор', () => analyze(rows));
console.log(
  `Переводов ${number(summary.count)}, счетов ${number(summary.accounts)}, дел ${number(summary.cases)}, плохих строк ${problemCount}`);
