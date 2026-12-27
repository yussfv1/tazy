// Что сторожим: один файл или целую папку. Из папки читаем все таблицы сразу, поэтому в неё можно просто складывать выписки.
import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { printOf } from '../../src/core/ledger.js';
import { readTransactions } from '../../src/core/csv.js';
import { decodeFile } from '../../src/core/table.js';
import { isUnnamed, keepIds, printsOf } from '../../src/core/unnamed.js';

const MANY = 200; // больше таблиц в одной папке не читаем

export function placeOf(path) {
  const files = new Map(); // файл → { mark, rows, absent }: заново читаем только то, что изменилось
  return {
    name: basename(path),

    /** null, если всё по-прежнему. Иначе { rows: все переводы, absent: каких колонок нет нигде, problems: что не прочиталось и почему }. */
    async look() {
      const folder = (await stat(path)).isDirectory(), list = folder ? await tables(path) : [path], problems = [];
      let moved = false;
      for (const file of files.keys()) if (!list.includes(file)) moved = files.delete(file);
      for (const file of list) {
        const { size, mtimeMs } = await stat(file), mark = `${size} ${mtimeMs}`, old = files.get(file);
        if (old?.mark === mark) continue;
        const { rows, error, absent } = readTransactions(decodeFile(await readFile(file)));
        // файл как раз сохраняют: пока верим тому, что было
        files.set(file, error ? { rows: [], absent: [], ...old, mark } : {
          mark, absent, rows: isUnnamed(absent) && old ? keepIds(rows, old.rows) : rows,
        });
        if (error) problems.push({ name: basename(file), error });
        moved = true;
      }
      if (!moved) return null;
      const lists = [...files.values()],
        absent = lists.map(one => one.absent).reduce((all, one) => all.filter(key => one.includes(key)), lists[0]?.absent ?? []);
      return { rows: folder ? together(files) : lists[0].rows, absent, problems };
    },
  };
}

const tables = async folder => (await readdir(folder)).filter(name => /\.csv$/i.test(name)).sort().slice(0, MANY).map(name => join(folder, name));

/** Один и тот же перевод бывает сразу в двух выписках, считаем его один раз. Нет своих номеров: добавляем к строке имя таблицы. */
function together(files) {
  const all = new Map();
  for (const [file, { rows, absent }] of files) {
    const named = !isUnnamed(absent), prints = named ? rows.map(printOf) : printsOf(rows), name = basename(file).replace(/\.csv$/i, '');
    rows.forEach((row, i) => { if (!all.has(prints[i])) all.set(prints[i], named ? row : { ...row, id: `${name} ${row.id}` }); });
  }
  return [...all.values()].sort((a, b) => a.time - b.time);
}
