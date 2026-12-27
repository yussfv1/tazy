// Что можно забрать из приложения: отчёт, таблица для Excel, оценки и картинка графа.
import { resultsCsv } from '../core/results.js';
import { plural } from '../core/words.js';
import { openReport } from '../report/open.js';
import { reasonsCsv } from '../report/table.js';
import { app } from './state.js';
import { download, el } from './dom.js';
import { savePhoto } from './graph-pane.js';
import { icon } from './icons.js';
import { menu } from './menu.js';

export const saveTable = () => download('tazy-prichiny.csv', reasonsCsv(app.result.rows, app.crypto?.wallets));
export const saveScores = () => download('results.csv', resultsCsv(app.result.rows));

const COUNT = 10; // столько дел попадёт в отчёт, если ничего не отмечено, см. src/report/content.js

export const saveMenu = ({ graph = true } = {}) => menu([icon('save'), el('span', null, 'Скачать'), icon('down')], [
  { title: 'Отчёт PDF', note: app.marked.size ? 'то, что вы отметили' : `${COUNT} самых опасных дел`, icon: 'report', onclick: openReport },
  { title: 'Таблица для Excel', note: 'переводы, оценки и причины', icon: 'rows', onclick: saveTable },
  { title: 'Оценки results.csv', note: plural(app.result.rows.length, 'перевод', 'перевода', 'переводов'), icon: 'file', onclick: saveScores },
  graph && { title: 'Картинка графа', note: 'PNG для письма', icon: 'picture', onclick: savePhoto },
], { id: 'save', label: 'Скачать' });
