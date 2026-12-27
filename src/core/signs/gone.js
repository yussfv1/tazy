// Куда деньги ушли потом. Нужен признакам, которые начинаются с того, что люди прислали деньги на один счёт.
import { between, fitting, total } from '../ledger.js';
import { NOSE } from '../nose.js';

/** Крупные переводы с этого счёта, которые вместе не больше того, что на него пришло. came: приход по времени. */
export function goneAfter(account, came, free) {
  const { part, drain } = NOSE.collector, sum = total(came);
  const later = between(account.out, came[0].time, came.at(-1).time + drain)
    .filter(row => row.amount >= sum * part && free(row));
  return fitting(later, sum * 1.05);
}
