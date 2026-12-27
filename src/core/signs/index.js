// Все признаки по порядку. Сначала целые схемы, потом отдельные странности.
// Новый признак: создай файл рядом, добавь его сюда и напиши тест в tests/signs.test.js.
import ring from './ring.js';
import chain from './chain.js';
import collector from './collector.js';
import split from './split.js';
import night from './night.js';
import teleport from './teleport.js';
import amount from './amount.js';
import small from './small.js';

export const SIGNS = [ring, chain, collector, night, split, teleport, amount, small];

/** Всё, что умеют находить признаки: название, вес, описание и наш ли это признак. */
export const FINDS = SIGNS.flatMap(sign => sign.finds);
export const nameOf = id => FINDS.find(item => item.id === id)?.name ?? id;
