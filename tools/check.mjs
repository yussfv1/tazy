// Честная проверка пса на выдуманных городах, где правильные ответы известны.
// Запуск: npm run check. То же самое есть в приложении на экране «Точность».
import { analyze } from '../src/core/analyze.js';
import { addUp, checkTown, compare } from '../src/fox/check.js';
import { addCoins, checkCoins } from '../src/fox/coins.js';
import { addRivals, checkRivals } from '../src/fox/rivals.js';
import { Town } from '../src/fox/town.js';

const TOWNS = Number(process.argv[2] ?? 60);
const FIRST_SEED = 5000;

/** coins: проверка второго файла, с кошельками. */
export function checkTowns(count, { firstSeed = FIRST_SEED, hard = false } = {}) {
  const towns = Array.from({ length: count }, (_, i) => checkTown(firstSeed + i, { hard }));
  return { ...addUp(towns), coins: addCoins(towns.map(checkCoins)), rivals: addRivals(towns.map(checkRivals)) };
}

/** Обычная таблица, где есть только дата, отправитель, получатель и сумма. Сколько пёс увидит без остальных колонок. */
export function checkPlain(count, options) {
  const plain = row => ({ ...row, channel: '', city: '', age: null });
  return addUp(Array.from({ length: count }, (_, i) => {
    const town = new Town(FIRST_SEED + i, options);
    return compare(analyze(town.rows.map(plain)).rows, town.truth, town.traps);
  }));
}

if (process.argv[1]?.endsWith('check.mjs')) {
  show('Обычные мошенники', checkTowns(TOWNS));
  show('Осторожные мошенники: деньги лежат до двух суток', checkTowns(TOWNS, { hard: true }));
  show('Обычные мошенники, в таблице только дата, отправитель, получатель и сумма', checkPlain(TOWNS));
}

function show(title, result) {
  const percent = share => `${(share * 100).toFixed(1).replace('.', ',')}%`;
  console.log(
    `\n=== ${title}\nГородов: ${result.towns}, переводов: ${result.count}, из них подозрительных: ${result.hidden}`);
  console.log(
    `Нашёл: ${result.found} (${percent(result.recall)}). Ложных тревог: ${result.extra}. Точность тревог: ${percent(result.precision)}\n`);
  for (const [kind, line] of Object.entries(result.kinds))
    console.log(`  ${kind.padEnd(14)} ${line.found} из ${line.all}`);
  console.log('На чём ошибся зря:', Object.keys(result.traps).length ? result.traps : 'ни на чём');
  if (!result.coins) return;
  for (const { name, recall, extra } of result.rivals) console.log(`  ${name}: нашёл ${percent(recall)}, зря ${extra}`);
  const { real, said, right, coins, exact } = result.coins;
  console.log(
    `Кошельки: дел, которые на них ведут, ${real}. Верно назвал ${right} (${percent(right / real)}), зря ${said - right}.`);
  console.log(`  Сам банковский перевод назвал точно в ${exact} случаях из ${coins} (${percent(exact / coins)}).`);
}
