// Все признаки по порядку. Сначала целые схемы, потом отдельные странности.
// Новый признак: создай файл рядом, добавь его сюда и напиши тест в tests/signs.test.js.
import ring from './ring.js';
import bait from './bait.js';
import pack from './pack.js';
import copy from './copy.js';
import pyramid from './pyramid.js';
import double from './double.js';
import exchange from './exchange.js';
import swap from './swap.js';
import path from './path.js';
import route from './route.js';
import chain from './chain.js';
import collector from './collector.js';
import split from './split.js';
import fan from './fan.js';
import night from './night.js';
import teleport from './teleport.js';
import amount from './amount.js';
import small from './small.js';

export const SIGNS = [
  ring, bait, pyramid, copy, double, exchange, swap, pack, path, route, chain, collector, night, split, fan,
  teleport, amount, small,
];

/** Всё, что умеют находить признаки: название, вес, описание и наш ли это признак. */
export const FINDS = SIGNS.flatMap(sign => sign.finds);
/** Дело, где ни один признак сам не дотянул до высокого риска, а вместе они дотянули. */
const MIXED = { id: 'mixed', name: 'Много странностей' };
export const nameOf = id => [...FINDS, MIXED].find(item => item.id === id)?.name ?? id;
