// Живая лента: дописывает переводы в файл один за другим, как это делает программа банка.
// Нужна, чтобы увидеть, как пёс сторожит настоящий файл. Запуск: npm run live
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SPEED = 120;                       // во сколько раз быстрее, чем в жизни
const START = '2026-11-24 11:45:00', END = '2026-11-24 23:59:59';
const FROM = fileURLToPath(new URL('../data/transactions.csv', import.meta.url));
export const LIVE = fileURLToPath(new URL('../data/live.csv', import.meta.url));

const timeOf = line => line.split(',')[1], ms = text => Date.parse(`${text.replace(' ', 'T')}Z`);

/** Готовит файл: в нём всё, что было до начала дня. Возвращает, сколько там строк и что ещё придёт. */
export function prepare() {
  const [header, ...lines] = readFileSync(FROM, 'utf8').trim().split(/\r?\n/);
  const sorted = lines.sort((a, b) => timeOf(a).localeCompare(timeOf(b)));
  const past = sorted.filter(line => timeOf(line) < START);
  const future = sorted.filter(line => timeOf(line) >= START && timeOf(line) <= END);
  writeFileSync(LIVE, `${[header, ...past].join('\n')}\n`);
  return { past: past.length, future };
}

/** Дописывает день, строка за строкой. onLine(строка) зовём после каждой, onEnd() в конце дня. */
export function pour(future, { onLine = () => {}, onEnd = () => {}, speed = SPEED } = {}) {
  const began = Date.now(), wait = text => (ms(text) - ms(START)) / speed - (Date.now() - began);
  for (const line of future)
    setTimeout(() => { appendFileSync(LIVE, `${line}\n`); onLine(line); }, wait(timeOf(line)));
  setTimeout(onEnd, wait(END));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { past, future } = prepare();
  console.log(
    `Файл готов: ${LIVE}\nСейчас в нём ${past} строк, дальше они будут приходить сами.\n\n1. Откройте этот файл в приложении.\n2. В `
      + `разделе «Дежурство» разрешите «Новые переводы».\n3. Нажмите Enter, и лента пойдёт. Остановить: Ctrl+C\n`);
  process.stdin.once('data', () => pour(future, {
    onLine: line => console.log(line),
    onEnd: () => { console.log('\nДень закончился.'); process.exit(); },
  }));
}
