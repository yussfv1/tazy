// Живая лента: дописывает переводы в файл один за другим, как это делает программа банка.
// Нужна, чтобы увидеть, как пёс сторожит настоящий файл. Запуск: npm run live
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SPEED = 120;                       // во сколько раз быстрее, чем в жизни
const START = '2026-11-24 11:45:00', END = '2026-11-24 23:59:59';
const FROM = fileURLToPath(new URL('../data/transactions.csv', import.meta.url));
const TO = fileURLToPath(new URL('../data/live.csv', import.meta.url));

const [header, ...lines] = readFileSync(FROM, 'utf8').trim().split(/\r?\n/);
const timeOf = line => line.split(',')[1], ms = text => Date.parse(`${text.replace(' ', 'T')}Z`);
const sorted = lines.sort((a, b) => timeOf(a).localeCompare(timeOf(b)));
const past = sorted.filter(line => timeOf(line) < START);
const future = sorted.filter(line => timeOf(line) >= START && timeOf(line) <= END);

writeFileSync(TO, `${[header, ...past].join('\n')}\n`);
console.log(
  `Файл готов: ${TO}\nСейчас в нём ${past.length} строк, дальше они будут приходить сами.\n\n1. Откройте этот файл в приложении.\n2. В разделе «Дежурство» включите «Новые строки в файле».\n3. Нажмите Enter, и лента пойдёт. Остановить: Ctrl+C\n`);

process.stdin.once('data', () => {
  const began = Date.now();
  for (const line of future) {
    setTimeout(
      () => { appendFileSync(TO, `${line}\n`); console.log(line); },
      (ms(timeOf(line)) - ms(START)) / SPEED - (Date.now() - began));
  }
  setTimeout(() => { console.log('\nДень закончился.'); process.exit(); }, (ms(END) - ms(START)) / SPEED);
});
