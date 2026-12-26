// «Нюх» пса: все границы и веса в одном месте.
// Вес 0–100 показывает, насколько признак подозрителен сам по себе. Веса складываются в score.js.
import { MINUTE, HOUR, DAY } from './words.js';

export const NOSE = {
  // Цепочка: деньги пришли на счёт и почти сразу ушли дальше
  chain: { minAmount: 60_000, wait: 90 * MINUTE, share: 0.8, part: 0.1, minSteps: 3, weight: 80, pairWeight: 45 },
  // Кольцо: деньги прошли по кругу и вернулись к началу
  ring: { minAmount: 60_000, period: 3 * DAY, share: 0.9, maxSteps: 6, weight: 80 },
  // Сборщик: много разных людей → один счёт → всё ушло дальше
  collector: { payers: 5, period: 48 * HOUR, drain: DAY, share: 0.7, weight: 75, quietWeight: 15 },
  // Дробление: несколько переводов чуть ниже круглой суммы
  split: { rounds: [50_000, 100_000, 200_000, 300_000, 500_000, 1_000_000], near: 0.97, count: 3, period: DAY, weight: 80 },
  // Ночная серия разным людям
  night: { from: 23, to: 6, count: 3, period: 30 * MINUTE, pause: 10 * MINUTE, weight: 75, singleWeight: 12 },
  // Дневная серия разным людям за несколько минут
  burst: { count: 4, period: 10 * MINUTE, weight: 45 },
  // Телепорт: один счёт платит в двух городах быстрее самолёта
  teleport: { speed: 1000, weight: 66, firstWeight: 35 },
  // Сумма намного выше обычной для счёта
  amount: { minAmount: 100_000, ratio: 10, weight: 72, someRatio: 5, someMin: 40_000, someWeight: 40, shopWeight: 35, inCaseWeight: 15 },
  // Небольшие странности: сами по себе тревогу не поднимают
  small: { newAccountDays: 30, newAccount: 10, cash: 10, firstTime: 12, bigAmount: 100_000 },
};

/** Выше этой оценки операцию с понятным объяснением (зарплата, подарок, магазин) не поднимаем. */
export const ALIBI_LIMIT = 35;
