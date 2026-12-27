// Показывает отчёт вместо экрана и сразу зовёт печать.
// Закрыть можно кнопкой, клавишей Esc или кнопкой «Назад» в браузере.
import { movesOf } from '../core/ledger.js';
import { app } from '../ui/state.js';
import { download, fileName } from '../ui/dom.js';
import { buildAccountReport } from './account.js';
import { accountPage } from './account-page.js';
import { buildReport } from './content.js';
import { reportPage } from './page.js';
import { reasonsCsv } from './table.js';

const PRINT = { title: 'Сохранить как PDF', onclick: () => window.print() };

/** Отчёт по всему, что отметили для проверки. */
export function openReport() {
  const report = buildReport({ result: app.result, marked: app.marked, file: app.file, crypto: app.crypto });
  if (show(report.pdfName, handlers => reportPage(report, handlers), [PRINT])) app.saved = true;
}

/** Отчёт по одному счёту: лист для печати и таблица его переводов. */
export function openAccountReport(id) {
  const report = buildAccountReport({ result: app.result, id, file: app.file, crypto: app.crypto });
  const account = app.result.accounts.get(id);
  const table = {
    title: 'Скачать таблицу',
    onclick: () => download(`tazy-${fileName(id)}.csv`,
      reasonsCsv(movesOf(account), app.crypto?.wallets))
  };
  return show(report.pdfName, handlers => accountPage(report, handlers), [PRINT, table]);
}

function show(name, draw, buttons) {
  if (document.querySelector('.report')) return false; // нажали дважды
  const pressed = document.activeElement?.textContent;
  const page = draw({ buttons, onClose: () => history.back() });

  // Экран под отчётом сменился: человек нажал «Назад» или открыл другой файл. Отчёт больше не нужен.
  const watcher = new MutationObserver(() => {
    watcher.disconnect();
    page.remove();
    document.body.classList.remove('reporting');
    [
      ...document.querySelectorAll('#main button'),
    ].find(button => button.textContent === pressed)?.focus({ preventScroll: true });
  });
  watcher.observe(document.getElementById('main'), { childList: true });

  history.pushState(history.state, '');
  document.body.classList.add('reporting');
  document.body.append(page);
  document.title = name; // браузер предложит это имя для PDF
  page.focus();
  setTimeout(() => window.print(), 100); // сначала страница появляется, потом открывается печать
  return true;
}
