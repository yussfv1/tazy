// В файл дописали строки, и номера дел сдвинулись. Находим то же самое дело, группу или кошелёк среди новых.

/** @returns функция: цель в старом разборе → та же цель в новом или null, если её больше нет */
export function movedTo(old, now, wallets) {
  const has = ({ rows }, { id }) => rows.some(row => row.id === id);
  const MOVES = {
    case: ({ id }) => {
      const { kind, rows: [first] } = old.cases.find(item => item.number === id);
      const same = now.cases.find(item => item.kind === kind && has(item, first)) ?? now.cases.find(item => has(item, first));
      return same && { type: 'case', id: same.number };
    },
    group: ({ id }) => {
      const { shared } = old.groups.find(group => group.number === id);
      const same = now.groups.find(group => group.shared.some(account => account.id === shared[0].id));
      return same && { type: 'group', id: same.number };
    },
    wallet: target => wallets.some(({ id }) => id === target.id) && target,
    row: target => target,
    account: target => target,
  };
  return target => (target && MOVES[target.type](target)) || null;
}

/** Отметка обратно в цель: «case:6» это дело №6. В номере кошелька двоеточие бывает своё, поэтому режем только по первому. */
export function fromKey(key) {
  const cut = key.indexOf(':'), type = key.slice(0, cut), id = key.slice(cut + 1);
  return { type, id: type === 'case' || type === 'group' ? Number(id) : id };
}
