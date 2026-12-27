// Черновик письма. Складываем его из посчитанного: что нашли, где деньги и что сделать. Отправляет письмо сам человек.
import { explainAccount, explainText, idsOf } from '../core/explain.js';
import { dayAndClock, fullPeriod, money, plural } from '../core/words.js';

const HELLO = 'Здравствуйте!', TOP = 5;
const ending = file => `Черновик собрал Тазы по файлу ${file}. Оценка показывает, куда посмотреть, и не доказывает вину. Решение принимает человек.`;

/** @returns {{ subject: string, text: string }} subject: тема письма. Без предмета пишем про весь файл */
export function letterAbout({ result, file, subject, item }) {
  const { title, lines } = LETTERS[subject?.type ?? 'file'](item ?? result);
  return {
    subject: `На проверку: ${title}`.replaceAll('\u00A0', ' '),
    text: [HELLO, '', ...lines.filter(Boolean), '', ending(file)].join('\n').replaceAll('\u00A0', ' '),
  };
}

const LETTERS = {
  case: item => ({
    title: `дело «${item.name}»`,
    lines: [
      `Прошу проверить дело «${item.name}». Риск ${item.score} из 100.`, item.story, item.now.text, '', `Операции: ${idsOf(item.rows)}.`,
      `Что сделать: ${item.ask}.`,
    ],
  }),
  group: group => ({
    title: `группа «${group.title}»`,
    lines: [
      `Прошу проверить связанные дела. ${group.title}.`, group.story, '', ...group.cases.map(item => `– ${item.name}, риск ${item.score}`), '',
      `${group.ask}.`,
    ],
  }),
  account: account => ({ title: `счёт ${account.id}`, lines: explainText(explainAccount(account)).split('\n').slice(2, -2) }),
  row: row => ({
    title: `перевод ${row.id}`,
    lines: [
      `Прошу проверить перевод ${row.id}: ${money(row.amount)} со счёта ${row.from} на ${row.to}, ${dayAndClock(row.time)}.`,
      `Риск ${row.risk.score} из 100, ${row.risk.level.name}.`, ...row.risk.reasons.map(({ text }) => `– ${text}`),
    ],
  }),
  file: ({ cases, summary }) => ({
    title: `${plural(cases.length, 'дело', 'дела', 'дел')} за ${fullPeriod(summary.from, summary.to)}`,
    lines: [
      `За ${fullPeriod(summary.from, summary.to)} нашлось `
        + `${plural(cases.length, 'подозрительное дело', 'подозрительных дела', 'подозрительных дел')}. Самые важные:`,
      '', ...cases.slice(0, TOP).flatMap(item => [`– ${item.name}, риск ${item.score}. ${item.now.text}`]),
    ],
  }),
};
