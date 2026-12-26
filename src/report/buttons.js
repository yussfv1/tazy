// Кнопки отчёта для экрана «Риски».
import { app } from '../ui/app.js';
import { download, el } from '../ui/dom.js';
import { openReport } from './open.js';
import { reasonsCsv } from './table.js';

export const reportButtons = () => [
  el('button.report-open', { type: 'button', onclick: openReport, title: 'Дела, которые вы отметили для проверки. Если ничего не отмечено, десять самых опасных' }, 'Скачать отчёт'),
  el('button', { type: 'button', onclick: () => download('tazy-prichiny.csv', reasonsCsv(app.result.rows)), title: 'Все переводы с оценкой и причинами. Открывается в Excel' }, 'Скачать таблицу'),
];
