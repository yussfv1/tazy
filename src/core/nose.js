// «Нюх» пса: все границы и веса в одном месте.
// Вес 0–100 показывает, насколько признак подозрителен сам по себе. Веса складываются в score.js.
import { MINUTE, HOUR, DAY } from './words.js';

const steps = (from, to, step) => Array.from({ length: (to - from) / step + 1 }, (_, i) => from + i * step);

export const NOSE = {
  // Цепочка: деньги пришли на счёт и скоро ушли дальше. pairWait: два перевода подряд бывают у всех, поэтому для них срок короче
  chain: { minAmount: 20_000, wait: 12 * HOUR, share: 0.8, part: 0.1, minSteps: 3, weight: 80, pairWait: 3 * HOUR, pairWeight: 45 },
  // Кольцо: деньги прошли по кругу и вернулись к началу
  ring: { minAmount: 20_000, period: 3 * DAY, share: 0.9, maxSteps: 6, weight: 80 },
  // Сборщик: много разных людей → один счёт → всё ушло дальше. slow: второй проход для тех, кто собирает не спеша
  collector: { payers: 5, period: 2 * DAY, slow: 3 * DAY, drain: DAY, share: 0.7, weight: 75, quietWeight: 15 },
  // Дробление: несколько переводов чуть ниже круглой суммы. rounds: какие суммы считаем круглыми
  split: {
    rounds: [...steps(50_000, 500_000, 50_000), ...steps(600_000, 1_000_000, 100_000), ...steps(1_500_000, 5_000_000, 500_000)],
    near: 0.95, count: 3, period: 2 * DAY, weight: 80,
  },
  // Ночная серия разным людям. minTotal: на меньшую сумму друзья могли просто скинуться, это ещё не дело
  night: { from: 23, to: 6, count: 3, period: HOUR, pause: 20 * MINUTE, minTotal: 50_000, weight: 75, singleWeight: 12 },
  // Дневная серия разным людям за несколько минут
  burst: { count: 4, period: 10 * MINUTE, weight: 45 },
  // Телепорт: картой одного счёта платят в двух городах, а на дорогу времени не было. flight: км/ч в самолёте, airport: дорога до него и посадка.
  // Вес меньше 70, чтобы город не был единственной причиной высокого риска
  teleport: { flight: 800, airport: HOUR, weight: 65, firstWeight: 35, limit: 69 },
  // Сумма намного выше обычной для счёта. noHistory: во сколько раз выше заметных сумм файла, если у счёта ещё нет своих
  amount: {
    minAmount: 100_000, ratio: 12, noHistory: 8, weight: 72, someRatio: 5, someMin: 40_000, someWeight: 40, shopWeight: 35,
    inCaseRatio: 1.5, inCaseWeight: 15,
  },
  // Небольшие странности: сами по себе тревогу не поднимают
  small: { newAccountDays: 30, newAccount: 10, cash: 10, firstTime: 12, bigAmount: 100_000 },
  // Группы: счёт получил деньги в одном деле и за эти дни отправил почти столько же в другом
  link: { period: 7 * DAY, share: 0.9 },
  // Кошельки: на кошелёк пришла почти та же сумма, что незадолго до этого ушла из банка. chance: как часто такое может совпасть случайно
  coin: { wait: 3 * HOUR, fee: 0.06, chance: 0.015, rare: 0.1 },
};

/** Обычные объяснения: на что пёс не лает. */
export const CALM = {
  // Магазин: платят много разных людей в разные дни, а сам он не отправляет. days: сколько дней хватит и какая это доля всего файла
  shop: { payers: 8, days: [3, 7], share: 0.2 },
  // Касса организации: столько отправок за день, что деньги уже не различить
  hub: { transfers: 150 },
  // Зарплата: давний счёт днём платит многим сразу, и деньги пришли на него заранее
  salary: { workers: 8, period: 2 * HOUR, age: 180, from: 8, to: 20, fresh: 0.2 },
};

/** Выше этой оценки операцию с понятным объяснением (зарплата, подарок, магазин) не поднимаем. */
export const ALIBI_LIMIT = 35;

/** Вес роли в деле, по нему считаем риск счёта. Город сам по себе счёт опасным не делает, поэтому у card меньше 70. */
export const ROLE_WEIGHT = {
  transit: 85, collector: 85, ring: 80, splitter: 78, target: 78, end: 75, burst: 74, card: 66,
  start: 55, spike: 55, odd: 55, payer: 45, receiver: 45,
};

/** Возможного пострадавшего и простого получателя держим на среднем уровне. */
export const VICTIM_LIMIT = 69;

/** Счёт без дел: какую часть оценки берём от его самой странной отправки и самого странного поступления. */
export const QUIET = { out: 0.8, in: 0.48, limit: 39 };
