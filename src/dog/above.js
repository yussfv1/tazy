// Настоящее окошко поверх всех программ. Его умеют открывать Edge, Chrome и новый Firefox на компьютере.
// Полоску с адресом сверху рисует сам браузер, убрать её сайт не может. Зато лишнюю кнопку в ней можно не показывать
const LOOK = { width: 300, height: 250, disallowReturnToOpener: true, preferInitialWindowPlacement: true };
const STYLES = ['styles/base.css', 'styles/window.css'];

export const canStandAbove = () => 'documentPictureInPicture' in window;

/**
 * Открывает окошко и ставит туда пса: put(место). onClose зовём, когда окошко закрыли. Работает только по
 * нажатию человека.
 */
export async function standAbove(put, onClose) {
  const opened = await window.documentPictureInPicture.requestWindow(LOOK), page = opened.document;
  page.documentElement.lang = 'ru';
  page.title = 'Тазы';
  await Promise.all(STYLES.map(path => new Promise(done => {
    // в сборке одним файлом стили лежат прямо на странице
    const inside = document.querySelector(`style[data-file="${path}"]`);
    if (inside) return done(page.head.append(page.importNode(inside, true)));
    const link = page.createElement('link');
    Object.assign(link, { rel: 'stylesheet', href: new URL(path, document.baseURI).href, onload: done, onerror: done });
    page.head.append(link);
  })));
  const host = page.createElement('div');
  host.style.cssText = 'position:fixed;inset:0';
  page.body.append(host);
  put(host);
  opened.addEventListener('pagehide', onClose, { once: true });
  return opened;
}
