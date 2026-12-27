// Экзамен: переводы придумал не наш код, а чужой. Его написала GPT-6.3 Astra по условию кейса, нашего «мозга»
// она не видела.
// Первый набор: половину его файлов мы разбирали, когда исправляли ошибки. Второй: другие схемы, их пёс встречает
// почти впервые.
// Запуск: npm run exam. Нужен Python 3, он строит файлы во временной папке. Подробности в tests/exam/README.md
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { decodeFile } from '../src/core/table.js';
import { addUp, compare } from '../src/fox/check.js';

const FIRST = 21, COUNT = 40; // файлы с 21 по 60: их мы открыли один раз, когда «мозг» был уже готов
const EXAMS = [{ name: 'first', title: 'Первый экзамен' }, { name: 'second', title: 'Второй экзамен, новые схемы' }];
const NAMES = {
  mule_chain: 'цепочка посредников', split_merge: 'разделили и собрали', ring: 'кольцо',
  structuring: 'чуть ниже круглой суммы',
  cloned_cards: 'копия карты', takeover: 'взломанный счёт', scam_pool: 'сбор с обманутых', dormant: 'проснувшийся счёт',
  bait_payments: 'наживка', coordinated: 'счета заодно',
  split_tree: 'деньги разошлись ветками', shadow_exchange: 'подпольный обменник', double_refund: 'двойной возврат',
  web_takeover: 'взлом через сайт',
  advance_fee: 'предоплата, которая растёт', ponzi: 'пирамида', card_testing: 'проба чужих карт',
  ghost_pay: 'зарплата несуществующим',
  atm_pool: 'сбор через банкоматы', split_invoice: 'счёт, разбитый на части',
};

/** Построить файлы, отдать их псу и сверить с ответами автора. */
export function runExam(name, first = FIRST, count = COUNT) {
  const folder = mkdtempSync(join(tmpdir(), 'tazy-exam-'));
  try {
    execFileSync('python3',
      [fileURLToPath(new URL(`../tests/exam/${name}.py`, import.meta.url)), String(first), String(count), folder],
      { stdio: ['ignore', 'ignore', 'inherit'] });
    const read = file => decodeFile(readFileSync(join(folder, file)));
    return addUp(Array.from({ length: count }, (_, i) => {
      const { rows } = readTransactions(read(`exam-${first + i}.csv`));
      const answers = read(`exam-${first + i}-labels.csv`).trim().split(/\r?\n/).slice(1).map(line => line.split(','));
      analyze(rows);
      return compare(rows,
        new Map(answers.filter(([, label]) => label === '1').map(([id, , kind]) => [id, NAMES[kind] ?? kind])));
    }));
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

if (process.argv[1]?.endsWith('exam.mjs')) {
  const percent = share => `${(share * 100).toFixed(1).replace('.', ',')}%`;
  for (const { name, title } of EXAMS) {
    const { towns, count, hidden, recall, precision, extra, kinds } = runExam(name);
    console.log(`\n=== ${title}. Файлов: ${towns}, переводов: ${count}, подозрительных: ${hidden}`);
    console.log(`Нашёл: ${percent(recall)}. Тревог по делу: ${percent(precision)}. Ложных тревог: ${extra}\n`);
    const list = Object.entries(kinds).sort(([, a], [, b]) => b.found / b.all - a.found / a.all);
    for (const [kind, { found, all }] of list) console.log(`  ${kind.padEnd(28)} ${found} из ${all}`);
  }
}
