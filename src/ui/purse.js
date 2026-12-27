// Значок кошелька. Стоит там, где у счёта оценка: у кошелька риска нет, он только продолжает след.
import { icon } from './icons.js';
import { el } from './dom.js';

export const purse = (big = false) => el(`span.purse${big ? '.big' : ''}`, { title: 'Кошелёк' }, icon('wallet'));
