// Что сторожим: один файл или целую папку. Из папки читаем все таблицы сразу, поэтому в неё можно просто складывать выписки.
import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { printOf } from '../../src/core/ledger.js';
import { readTransactions } from '../../src/core/csv.js';
import { decodeFile } from '../../src/core/table.js';

const MANY = 200; // больше таблиц в одной папке не читаем

export function placeOf(path) {
  const files = new Map(); // файл → { mark, rows, error }: заново читаем только то, что изменилось
  return {
    name: basename(path),

    /** null, если всё по-прежнему. Иначе { rows: все переводы, problems: какие файлы не прочитались и почему }. */
    async look() {
      const folder = (await stat(path)).isDirectory(), list = folder ? await tables(path) : [path], problems = [];
      let moved = false;
      for (const file of files.keys()) if (!list.includes(file)) moved = files.delete(file);
      for (const file of list) {
        const { size, mtimeMs } = await stat(file), mark = `${size} ${mtimeMs}`, old = files.get(file);
        if (old?.mark === mark) continue;
        const { rows, error } = readTransactions(decodeFile(await readFile(file)));
        files.set(file, { mark, rows: error ? old?.rows ?? [] : rows }); // файл как раз сохраняют: пока верим тому, что было
        if (error) problems.push({ name: basename(file), error });
        moved = true;
      }
      return moved ? { rows: together([...files.values()].map(({ rows }) => rows)), problems } : null;
    },
  };
}

const tables = async folder => (await readdir(folder)).filter(name => /\.csv$/i.test(name)).sort().slice(0, MANY).map(name => join(folder, name));

/** Один и тот же перевод бывает сразу в двух выписках, считаем его один раз. */
function together(lists) {
  if (lists.length < 2) return lists[0] ?? [];
  return [...new Map(lists.flat().map(row => [printOf(row), row])).values()].sort((a, b) => a.time - b.time);
}
