// Установка на компьютер, работа без интернета и открытие CSV двойным кликом.
import { app, openHandle } from './app.js';
import { el } from './dom.js';

let offer = null; // браузер готов установить приложение и ждёт нажатия

export function prepareInstall(redraw) {
  // На localhost копию не храним, чтобы при разработке всегда был свежий код
  if (location.protocol === 'https:') {
    navigator.serviceWorker?.register('sw.js').catch(problem => console.warn('Без интернета работать не получится:', problem.message));
  }
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); offer = event; redraw(); });
  window.addEventListener('appinstalled', () => { offer = null; redraw(); });
  // Приложение установлено, и человек открыл в нём файл CSV из папки
  window.launchQueue?.setConsumer(({ files }) => { if (files?.length && !app.busy) openHandle(files[0]); });
}

/** Кнопка появляется, только если браузер умеет устанавливать и приложение ещё не стоит. */
export const installButton = () => offer && el('button.install', { type: 'button', onclick: () => offer.prompt() }, 'Установить');
