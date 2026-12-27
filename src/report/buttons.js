// Кнопки отчёта для экрана «Риски».
import { app } from '../ui/app.js';
import { download, el } from '../ui/dom.js';
import { openReport } from './open.js';
import { reasonsCsv } from './table.js';

export const reportButtons = () => [
  el('button', {
    type: 'button', title: 'Дела, которые вы отметили для проверки. Если ничего не отмечено, десять самых опасных',
    onclick: openReport,
  }, 'Скачать отчёт'),
  el('button', {
    type: 'button', title: 'Все переводы с оценкой и причинами. Открывается в Excel',
    onclick: () => download('tazy-prichiny.csv', reasonsCsv(app.result.rows, app.crypto?.wallets)),
  }, 'Скачать таблицу'),
];
