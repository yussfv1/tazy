// В файл дописали строки, и после пересчёта номера дел сдвинулись. Ищем среди новых то же самое дело.
const has = ({ rows }, { id }) => rows.some(row => row.id === id);

/**
 * target: { type, id } из прежних данных. Возвращает его же с новым номером или null, если такого больше нет.
 * wallets: кошельки, найденные заново.
 */
export function sameTarget(target, old, now, wallets) {
  if (target?.type === 'case') {
    const { kind, rows: [first] } = old.cases.find(item => item.number === target.id);
    const same = now.cases.find(item => item.kind === kind && has(item, first)) ?? now.cases.find(item => has(item, first));
    return same ? { type: 'case', id: same.number } : null;
  }
  if (target?.type === 'group') {
    const { shared: [first] } = old.groups.find(group => group.number === target.id);
    const same = now.groups.find(group => group.shared.some(({ id }) => id === first.id));
    return same ? { type: 'group', id: same.number } : null;
  }
  if (target?.type === 'wallet') return wallets.some(({ id }) => id === target.id) ? target : null;
  return target;
}
