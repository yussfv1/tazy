// Что сторожим: один файл или целую папку. Из папки читаем все таблицы сразу, поэтому в неё можно просто складывать выписки.
import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { printOf } from '../../src/core/ledger.js';
import { readTransactions } from '../../src/core/csv.js';
import { decodeFile } from '../../src/core/table.js';
import { isUnnamed, keepIds, printsOf } from '../../src/core/unnamed.js';
import { plural } from '../../src/core/words.js';

const MANY = 500; // больше таблиц в одной папке не читаем: берём самые новые

export function placeOf(path) {
  const files = new Map(); // файл → { mark, rows, absent, lost }: заново читаем только то, что изменилось
  const names = new Map(); // перевод → номер, под которым его знает пёс. Прежние номера не меняем: он уже о них писал
  return {
    name: basename(path),

    /**
     * null, если всё по-прежнему. Иначе { rows: все переводы, absent: каких колонок нет нигде, lost: сколько строк с ошибкой,
     * blind: сколько таблиц сейчас не читаются совсем, problems: что не прочиталось и почему }.
     */
    async look() {
      const folder = (await stat(path)).isDirectory(), { list, extra } = folder ? await tables(path) : { list: [path], extra: 0 }, problems = [];
      let moved = false;
      for (const file of files.keys()) if (!list.includes(file)) moved = files.delete(file);
      for (const file of list) {
        const { size, mtimeMs } = await stat(file), mark = `${size} ${mtimeMs}`, old = files.get(file);
        if (old?.mark === mark) continue;
        const { rows, error, absent, problems: broken, problemCount } = readTransactions(decodeFile(await readFile(file)));
        // файл как раз сохраняют: пока верим тому, что было
        files.set(file, error ? { rows: [], absent: [], lost: 0, ...old, mark, blind: true } : {
          mark, absent, lost: problemCount, rows: isUnnamed(absent) && old ? keepIds(rows, old.rows) : rows,
        });
        if (error) problems.push({ name: basename(file), error });
        else if (problemCount) problems.push({ name: basename(file), error: aboutBroken(broken[0], problemCount) });
        moved = true;
      }
      if (!moved) return null;
      if (extra) problems.push({ name: basename(path), error: `таблиц здесь больше ${MANY}, читаю самые новые. Уберите старые в другую папку.` });
      const lists = [...files.values()],
        absent = lists.map(one => one.absent).reduce((all, one) => all.filter(key => one.includes(key)), lists[0]?.absent ?? []);
      return {
        rows: folder ? together(files, names) : lists[0].rows, absent, problems,
        lost: lists.reduce((sum, one) => sum + one.lost, 0), blind: lists.filter(one => one.blind).length,
      };
    },
  };
}

/** Таблицы из папки. extra: сколько старых не поместилось. */
async function tables(folder) {
  const all = (await readdir(folder)).filter(name => /\.csv$/i.test(name)).sort().map(name => join(folder, name));
  if (all.length <= MANY) return { list: all, extra: 0 };
  const dated = await Promise.all(all.map(async file => ({ file, time: (await stat(file)).mtimeMs })));
  return { list: dated.sort((a, b) => b.time - a.time).slice(0, MANY).map(({ file }) => file).sort(), extra: all.length - MANY };
}

/** Строку с ошибкой пёс не проверил, и человек должен об этом узнать. */
const aboutBroken = ({ line, text }, count) => `${plural(count, 'строку', 'строки', 'строк')} не прочитал. Строка ${line}: ${text}.`;

/**
 * Один и тот же перевод бывает сразу в двух выписках, считаем его один раз. Нет своих номеров или такой номер уже
 * есть у другого перевода: добавляем имя файла. names: перевод → номер, который пёс дал ему раньше.
 */
function together(files, names) {
  const all = new Map();
  for (const [file, { rows, absent }] of files) {
    const named = !isUnnamed(absent), prints = named ? rows.map(printOf) : printsOf(rows), name = basename(file).replace(/\.csv$/i, '');
    rows.forEach((row, i) => { if (!all.has(prints[i])) all.set(prints[i], { row, named, name }); });
  }
  for (const print of names.keys()) if (!all.has(print)) names.delete(print);
  const taken = new Set(names.values());
  return [...all].map(([print, { row, named, name }]) => {
    if (!names.has(print)) names.set(print, named && !taken.has(row.id) ? row.id : `${name} ${row.id}`);
    taken.add(names.get(print));
    return { ...row, id: names.get(print) };
  }).sort((a, b) => a.time - b.time);
}
