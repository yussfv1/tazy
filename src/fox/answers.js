// Файл с правильными ответами: номер операции и пометка, подозрительная она или нет.
// Так можно проверить пса на своих размеченных данных.
import { chooseDelimiter, splitLine } from '../core/table.js';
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
  const named = header.findIndex(name => /label|fraud|suspicious|scheme|answer|risk|score|ответ|схема|оценка/.test(
    name));
  const mark = named >= 0 ? named : header.length - 1;
  if (mark === id)
    return fail('В файле с ответами нужна вторая колонка: 1, если операция подозрительная, и 0, если нет.');

  // что в колонке: оценки от 0 до 100, названия схем или просто да и нет
  const scores = /score|risk|оценка/.test(header[mark]), schemes = /scheme|схема/.test(header[mark]);
  const truth = new Map(), known = new Set();
  for (const [i, cells] of table.slice(1).entries()) {
    const value = (cells[mark] ?? '').toLowerCase(), score = Number(value.replace(',', '.'));
    const bad = scores ? !(value && score >= 0 && score <= 100) : !schemes && !YES.has(value) && !NO.has(value);
    if (!value && !schemes) continue; // про эту операцию ответа нет
    if (bad)
      return fail(
        `Строка ${i + 2}: непонятный ответ «${value}». ${scores ? 'Нужна оценка от 0 до 100.' : 'Нужны 1 и 0.'}`);
    const isBad = scores ? score >= SUSPICIOUS : !NO.has(value);
    if (known.has(cells[id]) && truth.has(cells[id]) !== isBad)
      return fail(`Строка ${i + 2}: операция ${cells[id]} уже встречалась с другим ответом.`);
    known.add(cells[id]);
    if (isBad)
      truth.set(cells[id], schemes && !YES.has(value) ? value : 'подозрительный перевод');
  }
  return { truth, known, error: known.size ? null : 'В колонке с ответами пусто.' };
}
