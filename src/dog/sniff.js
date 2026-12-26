// Человек вставил кусок текста. Ищем в нём номера счетов и операций из открытого файла.
const shapeOf = word => word.replace(/\p{L}/gu, 'A').replace(/\d/g, '0');

/**
 * @returns {{ accounts: string[], rows: object[], strangers: string[] }}
 * strangers: слова, которые похожи на номер счёта, но в файле их нет
 */
export function sniff(text, { accounts, rows }) {
  const words = [...new Set(text.toUpperCase().split(/[^\p{L}\d_-]+/u).filter(Boolean))];
  const byName = new Map([...accounts.keys()].map(id => [id.toUpperCase(), id])), operations = new Map(rows.map(row => [row.id.toUpperCase(), row]));
  const shapes = new Set([...byName.keys()].map(shapeOf));
  const found = { accounts: [], rows: [], strangers: [] };
  for (const word of words) {
    if (byName.has(word)) found.accounts.push(byName.get(word));
    else if (operations.has(word)) found.rows.push(operations.get(word));
    else if (shapes.has(shapeOf(word))) found.strangers.push(word);
  }
  return found;
}
