// Тазы прямо на рабочем столе Windows: ни окна, ни рамки, ни адреса сверху. Нажмите на него и спросите, ответит в облачке.
// Запуск: двойной щелчок по desk.cmd. Свою таблицу можно перетащить мышью на этот файл, иначе пёс знает только учебную.
// Сайт так не умеет: рамку вокруг окошка рисует сам браузер, и убрать её нельзя.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { decodeFile } from '../src/core/table.js';
import { canSit, sitDown } from './guard/desk.mjs';
import { talker } from './guard/talk.mjs';
import { startServer } from './serve.mjs';
import { openWindow } from './window.mjs';

const STAY = '--stay', own = process.argv.slice(2).find(word => word !== STAY);
const path = own ?? fileURLToPath(new URL('../data/transactions.csv', import.meta.url));

if (!canSit()) {
  console.log('Без окна пёс сидит только в Windows. Здесь запустите npm start и нажмите «Поставить поверх окон».');
} else if (!process.argv.includes(STAY)) {
  // чёрное окно консоли на столе тоже ни к чему: пёс остаётся сам по себе, а эта команда заканчивается
  spawn(process.execPath, [fileURLToPath(import.meta.url), STAY, ...(own ? [own] : [])], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  console.log('Тазы выходит на рабочий стол. Убрать его: правая кнопка мыши по псу.');
} else sit();

function sit() {
  let result = null, trouble = '', address = null;
  try { result = analyze(readTransactions(decodeFile(readFileSync(path))).rows); } catch (problem) { trouble = problem.message; }
  const talk = talker(() => result);
  const dog = sitDown(async word => {
    if (word === 'leave' || word === 'broken') process.exit();
    if (word.startsWith('ask:')) dog.tell(talk(word.slice(4)));
    if (word === 'app' || word === 'press') { address ??= (await startServer()).address; openWindow(address); }
  });
  dog.tell({
    kind: 'say', pose: 'sit', title: 'Привет! Я Тазы', ms: 12_000, buttons: [], aloud: '',
    text: trouble ? `Таблицу не прочитал: ${trouble}` : 'Нажмите на меня и спросите что угодно. Потащите мышью, и я пересяду.',
  });
}
