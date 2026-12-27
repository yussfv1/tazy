// Поиск по счетам, операциям, датам и суммам.
// Понимает «асс0162» русскими буквами, «24 ноября», «24.11» и «476 000».
import { channelName, dayAndClock, money } from './words.js';

// Буквы, которые в русском и в латинице выглядят одинаково. Номер счёта часто набирают, забыв сменить раскладку.
const TWINS = {
  а: 'a', в: 'b', с: 'c', е: 'e', ё: 'e', н: 'h', к: 'k', м: 'm', о: 'o', р: 'p', т: 't', х: 'x', у: 'y', і: 'i',
};
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

const DAY_MONTH = new RegExp(`(\\d{1,2}) (${MONTHS.join('|')})[а-я]*`, 'g');

const two = value => String(value).padStart(2, '0');
export const twins = text => text.replace(/[авсеёнкмортхуі]/g, letter => TWINS[letter]);

/** Приводим к одному виду и то, что ищут, и то, где ищут: тогда их можно просто сравнить. */
function simplify(text) {
  return twins(String(text).toLowerCase().replace(/\u00A0/g, ' ')
    .replace(DAY_MONTH, (all, day, month) => date(day, MONTHS.indexOf(month) + 1))
    .replace(/\b\d{4}-(\d\d)-(\d\d)\b/g, (all, month, day) => date(day, month))
    .replace(/(?<![\d.])(\d{1,2})\.(\d{1,2})(\.\d{2,4})?(?![\d.])/g, (all, day, month) => date(day, month))
    .replace(/(?<![\d\p{L}.,:])\d{1,3}( \d{3})+(?!\d)/gu, sum => sum.replaceAll(' ', '')));
}
const date = (day, month) => `${two(Number(day))}.${two(Number(month))}`;

let texts = new WeakMap(); // текст для поиска собираем один раз, на большом файле это заметно
/** Открыли второй файл: у дел появились кошельки, и искать надо по новому тексту. */
export const forgetTexts = () => { texts = new WeakMap(); };

/** partsOf(item): кусочки текста, по которым этот предмет можно найти. */
export function search(list, query, partsOf) {
  const words = simplify(query).split(/[\s,;₸]+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter(item => {
    if (!texts.has(item)) texts.set(item, simplify(partsOf(item).join(' | ')));
    const text = texts.get(item);
    return words.every(word => text.includes(word));
  });
}

/** По этим словам ищем перевод и в таблице, и в списке рисков. */
export const rowParts = row => [
  row.id, row.from, row.to, row.city, channelName(row.channel), money(row.amount), dayAndClock(row.time),
];

/**
 * Номера из файла, которые мог набрать человек. Точное совпадение главнее: ACC123 и acc123 бывают разными счетами.
 * Если точного нет, подходят все, что отличаются только раскладкой или размером букв.
 */
export function sameName(names, text) {
  const typed = text.trim(), key = twins(typed.toLowerCase());
  const alike = [...names].filter(name => twins(name.toLowerCase()) === key);
  return alike.includes(typed) ? [typed] : alike;
}

/** Номер счёта из файла по тому, что набрал человек. null, если такого нет или похожих несколько. */
export function findAccount(accounts, text) {
  const found = sameName(accounts.keys(), text);
  return found.length === 1 ? found[0] : null;
}
