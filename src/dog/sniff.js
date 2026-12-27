// Человек вставил кусок текста. Ищем в нём номера счетов и операций из открытого файла.
import { groupBy } from '../core/ledger.js';
import { sameName, twins } from '../core/search.js';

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
  const names = groupBy([...accounts.keys()], keyOf); // под одним ключом могут быть и ACC123, и acc123
  const operations = new Map(rows.map(row => [keyOf(row.id), row]));
  const shapes = new Set([...names.keys()].map(shapeOf));
  const longest = [...names.keys()].reduce((most, { length }) => Math.max(most, length), 0);
  const spots = [...text.matchAll(/[\p{L}\d_-]+/gu)], words = spots.map(([word]) => word);
  const found = { accounts: new Set(), rows: new Set(), strangers: new Set() };

  for (let i = 0; i < words.length; i++) {
    const tries = [
      ...asWritten(text, spots, i, longest), { key: keyOf(words[i]), end: i }, ...glued(words, i, longest)
    ];
    const known = tries.find(({ key }) => names.has(key)), alike = tries.find(({ key }) => shapes.has(shapeOf(key)));
    if (known) for (const id of sameName(names.get(known.key), known.raw ?? words.slice(i, known.end + 1).join('')))
      found.accounts.add(id);
    else if (operations.has(keyOf(words[i]))) found.rows.add(operations.get(keyOf(words[i])));
    else if (alike) found.strangers.add(alike.key.toUpperCase());
    i = (known ?? alike ?? { end: i }).end;
  }
  return { accounts: [...found.accounts], rows: [...found.rows], strangers: [...found.strangers] };
}

/**
 * Это слово вместе со следующими, как в тексте: в номере бывают пробелы, точки и «/», а по краям скобки.
 * Сначала самый длинный кусок.
 */
function asWritten(text, spots, start, longest) {
  const list = [], [head] = /[^\p{L}\d\s]?$/u.exec(text.slice(0, spots[start].index));
  for (let end = start; end < spots.length; end++) {
    const until = spots[end].index + spots[end][0].length, raw = text.slice(spots[start].index, until);
    if (raw.length > longest) break;
    const [tail] = /^[^\p{L}\d\s]?/u.exec(text.slice(until, until + 2));
    for (const word of [raw, raw + tail, head + raw, head + raw + tail].slice(end > start ? 0 : 1))
      if (word !== raw || end > start) list.unshift({ key: keyOf(word), raw: word, end });
  }
  return list;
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
