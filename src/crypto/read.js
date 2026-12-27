// Второй файл: сколько и когда пришло на крипто-кошельки. Хватает трёх колонок: кошелёк, сумма, время.
import { aboutAmount, aboutTime, parseAmount, parseTime } from '../core/csv.js';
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
    names: ['amount_kzt', 'сумма', 'сумма_в_тенге'],
  },
  {
    key: 'timestamp',
    title: 'Дата и время',
    example: '2026-11-24 13:31:08',
    names: ['time', 'datetime', 'время', 'дата', 'дата_и_время'],
  },
];

export function readCoins(text) {
  const table = readTable(text, COIN_COLUMNS, readCoin);
  return table.error && isBank(text)
    ? { ...table, error: 'Это банковские переводы, а здесь нужен файл с кошельками.' }
    : table;
}

function readCoin(value, seen, line) {
  const wallet = value('wallet'), when = value('timestamp'), sum = value('amount');
  const time = parseTime(when), amount = parseAmount(sum);
  if (!wallet) return { problem: 'не указан кошелёк' };
  if (time === null) return { problem: `${wallet}: ${aboutTime(when)}` };
  if (amount === null) return { problem: `${wallet}: ${aboutAmount(sum)}` };
  return { row: { id: `${wallet}, строка ${line}`, wallet, time, amount } };
}

/** Похож ли файл на выгрузку с кошельками: так пёс поймёт, что ему бросили второй файл, а не новый банковский. */
export function looksLikeCoins(text) {
  const [{ key, names }] = COIN_COLUMNS, here = columnNames(text);
  return !isBank(text) && [key, ...names].some(name => here.includes(name));
}

const isBank = text => columnNames(text).includes('receiver_account');
