// Установка на компьютер, быстрый запуск без интернета и открытие CSV двойным кликом.
import { openHandle } from './files.js';
import { el } from './dom.js';
import { app } from './state.js';

let offer = null; // браузер готов установить приложение и ждёт нажатия

export function prepareInstall(redraw) {
  if (location.protocol === 'file:') return; // открыли tazy.html двойным щелчком: всё уже на компьютере, ставить нечего
  document.head.append(
    el('link', { rel: 'manifest', href: 'manifest.webmanifest' }),
    el('link', { rel: 'apple-touch-icon', href: 'icons/icon-apple-180.png' }));
  navigator.serviceWorker?.register('sw.js').catch(problem => console.warn(
    'Без интернета работать не получится:',
    problem.message));
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); offer = event; redraw(); });
  window.addEventListener('appinstalled', () => { offer = null; redraw(); });
  // Приложение установлено, и человек открыл в нём файл CSV из папки
  window.launchQueue?.setConsumer(({ files }) => { if (files?.length && !app.busy) openHandle(files[0]); });
}

/** Что сделать по кнопке «Установить». null: браузер не умеет или приложение уже стоит, тогда и кнопки нет. */
export const install = () => offer && (() => offer.prompt());
