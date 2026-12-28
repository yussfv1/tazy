// Второй файл: сколько и когда пришло на крипто-кошельки. Хватает трёх колонок: кошелёк, сумма, время.
import { COLUMNS, CURRENCY, aboutAmount, aboutCurrency, aboutTime, inForeign, parseAmount, parseTime } from '../core/csv.js';
import { columnNames, readTable } from '../core/table.js';

export const COIN_COLUMNS = [
  {
    key: 'wallet',
    title: 'Номер кошелька',
    example: 'WAL0007',
    names: ['wallet_id', 'wallet_address', 'address', 'кошелёк', 'кошелек'],
  },
  {
    key: 'amount', title: 'Сколько пришло, в тенге', example: '393400',
    names: ['amount_kzt', 'сумма', 'сумма_в_тенге'], wrong: inForeign,
  },
  {
    key: 'timestamp',
    title: 'Дата и время',
    example: '2026-11-24 13:31:08',
    names: ['time', 'datetime', 'время', 'дата', 'дата_и_время'],
  },
];

export function readCoins(text) {
  const table = readTable(text, [...COIN_COLUMNS, CURRENCY], readCoin);
  return table.error && isBank(text)
    ? { ...table, error: 'Это банковские переводы, а здесь нужен файл с кошельками.' }
    : table;
}

function readCoin(value, seen, line, title) {
  const wallet = value('wallet'), when = value('timestamp'), sum = value('amount');
  const time = parseTime(when), amount = parseAmount(sum);
  const strange = aboutCurrency(value(CURRENCY.key), title('amount'));
  if (!wallet) return { problem: 'не указан кошелёк' };
  if (strange) return { problem: `${wallet}: ${strange}` };
  if (time === null) return { problem: `${wallet}: ${aboutTime(when)}` };
  if (amount === null) return { problem: `${wallet}: ${aboutAmount(sum)}` };
  return { row: { id: `${wallet}, строка ${line}`, wallet, time, amount } };
}

/** Похож ли файл на выгрузку с кошельками: так пёс поймёт, что ему бросили второй файл, а не новый банковский. */
export function looksLikeCoins(text) {
  const [{ key, names }] = COIN_COLUMNS, here = columnNames(text);
  return !isBank(text) && [key, ...names].some(name => here.includes(name));
}

/** Есть и отправитель, и получатель: это переводы, даже если рядом стоит колонка с кошельком. Такую таблицу мы и сами сохраняем. */
function isBank(text) {
  const here = columnNames(text);
  return ['sender_account', 'receiver_account'].every(id => {
    const { key, names } = COLUMNS.find(column => column.key === id);
    return [key, ...names].some(name => here.includes(name));
  });
}
