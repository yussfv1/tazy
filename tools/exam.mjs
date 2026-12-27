// Экзамены: переводы придумал не наш код, а чужой. Шесть генераторов написала GPT-6.3 Astra по условию кейса,
// нашего «мозга» она не видела. Самую первую встречу с каждым мы записали в tests/exam/README.md, а потом
// разбирали ошибки. Поэтому здесь берём другие файлы тех же авторов: по ним «мозг» не исправляли.
// Запуск: npm run exam. Нужен Python 3, он строит файлы во временной папке.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { decodeFile } from '../src/core/table.js';
import { addUp, compare } from '../src/fox/check.js';

const FIRST = 61, COUNT = 40; // разбирали только файлы с 1 по 60
export const EXAMS = {
  first: 'Первый экзамен', second: 'Второй экзамен', third: 'Третий экзамен', fourth: 'Четвёртый экзамен',
  fifth: 'Пятый экзамен', sixth: 'Шестой экзамен',
};
const NAMES = {
  mule_chain: 'цепочка посредников', mule_chains: 'цепочка посредников', relay: 'цепочка посредников', split_merge: 'разделили и собрали',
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
  broker: 'лжеброкер', paired_scam: 'лжеброкер', round_trip: 'кольцо в несколько кругов',
  collection: 'сбор с обманутых',
  double_charge: 'двойное списание', new_network: 'счета заодно',
  security_call: 'звонок «из службы безопасности»', casino: 'подпольное казино', false_investment: 'пирамида с процентами',
  loan_broker: 'кредиты на новые счета', dormant_takeover: 'проба, потом списание',
};

/** Построить файлы, отдать их псу и сверить с ответами автора. */
export function runExam(name) {
  const folder = mkdtempSync(join(tmpdir(), 'tazy-exam-'));
  try {
    execFileSync('python3',
      [fileURLToPath(new URL(`../tests/exam/${name}.py`, import.meta.url)), String(FIRST), String(COUNT), folder],
      { stdio: ['ignore', 'ignore', 'inherit'] });
    const read = file => decodeFile(readFileSync(join(folder, file)));
    return addUp(Array.from({ length: COUNT }, (_, i) => {
      const { rows } = readTransactions(read(`exam-${FIRST + i}.csv`));
      const answers = read(`exam-${FIRST + i}-labels.csv`).trim().split(/\r?\n/).slice(1).map(line => line.split(','));
      analyze(rows);
      return compare(rows,
        new Map(answers.filter(([, label]) => label === '1').map(([id, , kind]) => [id, NAMES[kind] ?? kind])));
    }));
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

if (process.argv[1]?.endsWith('exam.mjs')) {
  const percent = share => `${(share * 100).toFixed(1).replace('.', ',')}%`;
  for (const [name, title] of Object.entries(EXAMS)) {
    const { towns, count, hidden, recall, precision, extra, kinds } = runExam(name);
    console.log(`\n=== ${title}. Файлов: ${towns}, переводов: ${count}, подозрительных: ${hidden}`);
    console.log(`Нашёл: ${percent(recall)}. Тревог по делу: ${percent(precision)}. Ложных тревог: ${extra}\n`);
    const list = Object.entries(kinds).sort(([, a], [, b]) => b.found / b.all - a.found / a.all);
    for (const [kind, { found, all }] of list) console.log(`  ${kind.padEnd(28)} ${found} из ${all}`);
  }
}
