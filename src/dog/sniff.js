// Человек вставил кусок текста. Ищем в нём номера счетов и операций из открытого файла.
import { twins } from '../core/search.js';

// такие номера часто пишут кусками: «KZ75 125K ZT10 0000 0162». Короткие не склеиваем, иначе за номер сойдёт
// любая сумма
const LONG = 10;
const shapeOf = word => word.replace(/\p{L}/gu, 'A').replace(/\d/g, '0');
const keyOf = word => twins(word.toLowerCase());

/**
 * @returns {{ accounts: string[], rows: object[], strangers: string[] }}
 * strangers: слова, которые похожи на номер счёта, но в файле их нет
 */
export function sniff(text, { accounts, rows }) {
  const names = new Map([...accounts.keys()].map(id => [keyOf(id), id]));
  const operations = new Map(rows.map(row => [keyOf(row.id), row]));
  const shapes = new Set([...names.keys()].map(shapeOf));
  const longest = [...names.keys()].reduce((most, { length }) => Math.max(most, length), 0);
  const words = text.split(/[^\p{L}\d_-]+/u).filter(Boolean);
  const found = { accounts: new Set(), rows: new Set(), strangers: new Set() };

  for (let i = 0; i < words.length; i++) {
    const tries = [{ key: keyOf(words[i]), end: i }, ...glued(words, i, longest)];
    const known = tries.find(({ key }) => names.has(key)), alike = tries.find(({ key }) => shapes.has(shapeOf(key)));
    if (known) found.accounts.add(names.get(known.key));
    else if (operations.has(tries[0].key)) found.rows.add(operations.get(tries[0].key));
    else if (alike) found.strangers.add(alike.key.toUpperCase());
    i = (known ?? alike ?? tries[0]).end;
  }
  return { accounts: [...found.accounts], rows: [...found.rows], strangers: [...found.strangers] };
}

/** Это слово вместе со следующими, без пробелов. end: номер последнего из них. */
function glued(words, start, longest) {
  const list = [];
  let key = keyOf(words[start]);
  for (let end = start + 1; end < words.length && key.length + words[end].length <= longest; end++) {
    key += keyOf(words[end]);
    if (key.length >= LONG) list.push({ key, end });
  }
  return list;
}
