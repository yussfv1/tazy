// Файл с правильными ответами: номер операции и пометка, подозрительная она или нет.
// Так можно проверить пса на своих размеченных данных.
import { chooseDelimiter, splitLine } from '../core/csv.js';
import { SUSPICIOUS } from '../core/score.js';

const NO = new Set(['', '0', 'false', 'no', 'нет', 'normal', 'обычный', 'legit', 'low']);
const YES = new Set(['1', 'true', 'yes', 'да', 'fraud', 'suspicious', 'high']);

/** @returns {{truth: Map, known: Set, error: string|null}} known: все операции, про которые есть ответ */
export function readAnswers(text) {
  const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r\n|\n|\r/).filter(line => line.trim());
  const fail = error => ({ truth: new Map(), known: new Set(), error });
  if (lines.length < 2) return fail('В файле с ответами нет строк.');

  const delimiter = chooseDelimiter(lines[0]);
  const table = lines.map(line => splitLine(line, delimiter).cells.map(cell => cell.trim()));
  const header = table[0].map(name => name.toLowerCase()), id = header.indexOf('transaction_id');
  if (id < 0) return fail('В файле с ответами нужна колонка transaction_id.');
  const named = header.findIndex(name => /label|fraud|suspicious|scheme|answer|risk|ответ|схема/.test(name));
  const mark = named >= 0 ? named : header.length - 1;
  if (mark === id)
    return fail('В файле с ответами нужна вторая колонка: 1, если операция подозрительная, и 0, если нет.');

  const values = table.slice(1).map(cells => (cells[mark] ?? '').toLowerCase());
  // оценки 0–100
  const scores = values.every(value => /^\d+([.,]\d+)?$/.test(value)) && values.some(value => Number(value) > 1);
  const truth = new Map(), known = new Set();
  table.slice(1).forEach((cells, i) => {
    known.add(cells[id]);
    const value = values[i];
    if (scores ? Number(value) >= SUSPICIOUS : !NO.has(value))
      truth.set(cells[id], scores || YES.has(value) ? 'подозрительный перевод' : value);
  });
  return { truth, known, error: null };
}
