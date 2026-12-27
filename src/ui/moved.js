// В файл дописали строки, и номера дел сдвинулись. Находим то же самое дело, группу или кошелёк среди новых.
// Файл могли и заменить: тогда прежних переводов и счетов в нём нет, и показывать нечего.
import { printOf } from '../core/ledger.js';

/** То же дело в другом разборе: тот же вид и больше всего общих переводов. Один перевод бывает в двух делах сразу. */
export function sameCase(cases, { kind, rows }) {
  const ids = new Set(rows.map(({ id }) => id)), shared = item => item.rows.filter(({ id }) => ids.has(id)).length;
  const alike = cases.filter(shared).sort((a, b) => (b.kind === kind) - (a.kind === kind) || shared(b) - shared(a));
  return alike[0] ?? null;
}

/** @returns функция: цель в старом разборе → та же цель в новом или null, если её больше нет */
export function movedTo(old, now, wallets) {
  const prints = new Set(now.rows.map(printOf)), stays = row => prints.has(printOf(row));
  const MOVES = {
    case: ({ id }) => {
      const { kind, rows } = old.cases.find(item => item.number === id);
      const same = sameCase(now.cases, { kind, rows: rows.filter(stays) });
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

/**
 * В истории браузера и в разговоре рядом с номером дела или группы лежит то, что не сдвинется: первый перевод целиком.
 * Одного номера мало: T000001 бывает в каждом файле.
 */
export const withKey = (target, item) => {
  if (target?.type === 'case') return { ...target, key: printOf(item.rows[0]), kind: item.kind };
  return target?.type === 'group' ? { ...target, key: printOf(item.cases[0].rows[0]) } : target;
};
export function byKey({ type, id, key, kind }, { cases, groups }) {
  const holds = item => item.rows.some(row => printOf(row) === key);
  const same = key && (type === 'case'
    ? cases.find(item => item.kind === kind && holds(item)) ?? cases.find(holds)
    : groups.find(group => group.cases.some(holds)));
  return { type, id: same ? same.number : key ? null : id }; // под прежним номером теперь стоит другое дело
}

/**
 * Отметка обратно в цель: «case:6» это дело №6. В номере кошелька двоеточие бывает своё, поэтому режем только
 * по первому.
 */
export function fromKey(key) {
  const cut = key.indexOf(':'), type = key.slice(0, cut), id = key.slice(cut + 1);
  return { type, id: type === 'case' || type === 'group' ? Number(id) : id };
}
