// В файл дописали строки, и номера дел сдвинулись. Находим то же самое дело, группу или кошелёк среди новых.
// Файл могли и заменить: тогда прежних переводов и счетов в нём нет, и показывать нечего.
import { printOf } from '../core/ledger.js';

/** @returns функция: цель в старом разборе → та же цель в новом или null, если её больше нет */
export function movedTo(old, now, wallets) {
  const has = ({ rows }, { id }) => rows.some(row => row.id === id);
  const prints = new Set(now.rows.map(printOf)), stays = row => prints.has(printOf(row));
  const MOVES = {
    case: ({ id }) => {
      const { kind, rows } = old.cases.find(item => item.number === id), first = rows.find(stays);
      const same = first
        && (now.cases.find(item => item.kind === kind && has(item, first)) ?? now.cases.find(item => has(item, first)));
      return same && { type: 'case', id: same.number };
    },
    group: ({ id }) => {
      const { shared } = old.groups.find(group => group.number === id);
      const same = now.groups.find(group => group.shared.some(account => account.id === shared[0].id));
      return same && { type: 'group', id: same.number };
    },
    wallet: target => wallets.some(({ id }) => id === target.id) && target,
    row: target => stays(old.rows.find(row => row.id === target.id)) && target,
    account: target => now.accounts.has(target.id) && target,
  };
  return target => (target && MOVES[target.type](target)) || null;
}

/** В истории браузера рядом с номером дела или группы лежит то, что не сдвинется: первый перевод или общий счёт. */
export const withKey = (target, item) => {
  if (target?.type === 'case') return { ...target, key: item.rows[0].id };
  return target?.type === 'group' ? { ...target, key: item.shared[0].id } : target;
};
export function byKey({ type, id, key }, { cases, groups }) {
  const same = key && (type === 'case'
    ? cases.find(({ rows }) => rows.some(row => row.id === key))
    : groups.find(({ shared }) => shared.some(account => account.id === key)));
  return { type, id: same ? same.number : id };
}

/**
 * Отметка обратно в цель: «case:6» это дело №6. В номере кошелька двоеточие бывает своё, поэтому режем только
 * по первому.
 */
export function fromKey(key) {
  const cut = key.indexOf(':'), type = key.slice(0, cut), id = key.slice(cut + 1);
  return { type, id: type === 'case' || type === 'group' ? Number(id) : id };
}
