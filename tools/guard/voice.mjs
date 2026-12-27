// Голос пса на рабочем столе. Проигрыватель Windows понимает MP3, поэтому вырезаем из записей нужные кадры и кладём подряд.
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openLines, piecesOf } from '../../src/voice/pieces.js';

const BYTES = 96, LONG = 24; // один кадр: 96 байт, 24 мс звука
const LATE = 46; // раскодированный звук выходит на столько позже, мс
const SILENT = 9; // этот кадр в самом начале записи пустой: из него складываем паузы

let voice = null;
const open = () => {
  const path = name => new URL(`../../data/${name}`, import.meta.url);
  voice ??= { records: openLines(JSON.parse(readFileSync(path('voice.json'), 'utf8'))), sound: readFileSync(path('voice.mp3')) };
  return voice;
};

/** Фраза → готовый MP3. split: какие слова это номера счетов. */
export function mp3Of(text, split) {
  const { records, sound } = open(), cut = (from, to) => sound.subarray(from * BYTES, to * BYTES);
  return Buffer.concat(piecesOf(text, records, split).flatMap(({ from, to, pause }) => [
    cut(Math.floor((from + LATE) / LONG), Math.ceil((to + LATE) / LONG)),
    ...Array(Math.round(pause / LONG)).fill(cut(SILENT, SILENT + 1)),
  ]));
}

const NAME = /^tazy-\d+-\d+\.mp3$/;
/** Записывает фразу в файл для проигрывателя. Пёс сотрёт его сам, как только договорит: в ней могли быть суммы. */
export function tape() {
  let count = 0;
  for (const name of readdirSync(tmpdir()).filter(name => NAME.test(name))) {
    try { rmSync(join(tmpdir(), name)); } catch { /* другой сторож сейчас говорит */ } // а осталось, если прошлого закрыли на полуслове
  }
  return (text, split) => {
    const path = join(tmpdir(), `tazy-${process.pid}-${++count}.mp3`);
    writeFileSync(path, mp3Of(text, split));
    return path;
  };
}
