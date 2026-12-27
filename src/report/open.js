// Показывает отчёт вместо экрана и сразу зовёт печать.
// Закрыть можно кнопкой, клавишей Esc или кнопкой «Назад» в браузере.
import { app } from '../ui/app.js';
import { el } from '../ui/dom.js';
import { buildReport } from './content.js';
import { reportPage } from './page.js';

// Стили подключаем отсюда: весь отчёт живёт в своей папке и не трогает чужие файлы
const styles = new Promise(done => document.head.append(el('link', { rel: 'stylesheet', href: 'styles/report.css', onload: done, onerror: done })));

export async function openReport() {
  await styles;
  if (document.querySelector('.report')) return; // нажали дважды, пока грузились стили
  const report = buildReport({ result: app.result, marked: app.marked, file: app.file });
  app.saved = true;
  const place = window.scrollY;
  const page = reportPage(report, { onPrint: () => window.print(), onClose: () => history.back() });

  // Экран под отчётом сменился: человек нажал «Назад» или открыл другой файл. Отчёт больше не нужен.
  const watcher = new MutationObserver(() => {
    watcher.disconnect();
    page.remove();
    document.body.classList.remove('reporting');
    window.scrollTo(0, place);
    document.querySelector('.report-open')?.focus({ preventScroll: true });
  });
  watcher.observe(document.getElementById('main'), { childList: true });

  history.pushState(history.state, '');
  document.body.classList.add('reporting');
  document.body.append(page);
  document.title = report.pdfName; // браузер предложит это имя для PDF
  window.scrollTo(0, 0);
  page.focus();
  setTimeout(() => window.print(), 100); // сначала страница появляется, потом открывается печать
}
