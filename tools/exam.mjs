// Экзамены: переводы придумал не наш код, а чужой. Пять генераторов написала GPT-6.3 Astra по условию кейса,
// нашего «мозга» она не видела. Первые четыре мы потом разбирали, поэтому берём из них файлы, которых не открывали.
// Пятый открыли в самом конце и «мозг» после него не меняли: его результат и есть первая встреча.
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

const UNSEEN = { first: 61, count: 40 }; // файлы с 61 по 100: по ним «мозг» не исправляли
const EXAMS = {
  first: { title: 'Первый экзамен, другие файлы', ...UNSEEN },
  second: { title: 'Второй экзамен, другие файлы', ...UNSEEN },
  third: { title: 'Третий экзамен, другие файлы', ...UNSEEN },
  fourth: { title: 'Четвёртый экзамен, другие файлы', ...UNSEEN },
  fifth: { title: 'Пятый экзамен, первая встреча', first: 1, count: 60 },
};
const NAMES = {
  mule_chain: 'цепочка посредников', relay: 'цепочка посредников', split_merge: 'разделили и собрали',
  diamond: 'разделили и собрали', funnel: 'разделили и собрали', ring: 'кольцо', carousel: 'кольцо в несколько кругов',
  structuring: 'чуть ниже круглой суммы', split_limit: 'чуть ниже круглой суммы',
  cloned_cards: 'копия карты', card_clone: 'копия карты', cloned_card: 'копия карты',
  takeover: 'взломанный счёт', web_takeover: 'взлом через сайт', scam_pool: 'сбор с обманутых',
  cash_pool: 'сбор с обманутых', atm_pool: 'сбор через банкоматы', fake_shop: 'магазин-обманка',
  dormant: 'проснувшийся счёт', dormant_farm: 'проснувшиеся счета', bait_payments: 'наживка',
  coordinated: 'счета заодно', split_tree: 'деньги разошлись ветками', shadow_exchange: 'подпольный обменник',
  double_refund: 'двойной возврат', advance_fee: 'предоплата, которая растёт', fee_ladder: 'предоплата, которая растёт',
  ponzi: 'пирамида', pyramid: 'пирамида', card_testing: 'проба чужих карт', probe_drain: 'проба, потом списание',
  ghost_pay: 'зарплата несуществующим', split_invoice: 'счёт, разбитый на части', invoice_switch: 'подмена счёта',
  paid_return: 'возврат за вознаграждение', copied_batch: 'одинаковые платежи', task_scam: 'задания за деньги',
  broker: 'лжеброкер',
};

/** Построить файлы, отдать их псу и сверить с ответами автора. */
export function runExam(name) {
  const { first, count } = EXAMS[name], folder = mkdtempSync(join(tmpdir(), 'tazy-exam-'));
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
  for (const [name, { title }] of Object.entries(EXAMS)) {
    const { towns, count, hidden, recall, precision, extra, kinds } = runExam(name);
    console.log(`\n=== ${title}. Файлов: ${towns}, переводов: ${count}, подозрительных: ${hidden}`);
    console.log(`Нашёл: ${percent(recall)}. Тревог по делу: ${percent(precision)}. Ложных тревог: ${extra}\n`);
    const list = Object.entries(kinds).sort(([, a], [, b]) => b.found / b.all - a.found / a.all);
    for (const [kind, { found, all }] of list) console.log(`  ${kind.padEnd(28)} ${found} из ${all}`);
  }
}
