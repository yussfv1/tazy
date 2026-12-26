// Записывает results.csv в корень проекта. Считает тот же код, что и на экране.
// Запуск: npm run results
import { readFileSync, writeFileSync } from 'node:fs';
import { readTransactions } from '../src/core/csv.js';
import { analyze } from '../src/core/analyze.js';
import { resultsCsv } from '../src/core/results.js';

const root = new URL('../', import.meta.url);
const { rows, error } = readTransactions(readFileSync(new URL('data/transactions.csv', root), 'utf8'));
if (error) throw new Error(error);

const { summary } = analyze(rows);
writeFileSync(new URL('results.csv', root), resultsCsv(rows));
console.log(`results.csv готов: ${summary.count} операций, подозрительных ${summary.suspicious}, дел ${summary.cases}`);
