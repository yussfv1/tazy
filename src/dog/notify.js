// Уведомление системы: приходит, когда приложение свёрнуто и пса не видно.
// Сумм и номеров в нём нет: уведомление могут увидеть и на закрытом экране.
export const canNotify = () => 'Notification' in window;

/** Браузер спросит человека. true, если разрешил. */
export const askNotify = async () => await Notification.requestPermission() === 'granted';

export function notify(title, text, onClick) {
  if (!canNotify() || Notification.permission !== 'granted') return;
  try {
    const note = new Notification(title, { body: text, tag: 'tazy' }); // одинаковый tag: новое уведомление заменяет прежнее, а не копится
    note.onclick = () => { window.focus(); note.close(); onClick(); };
  } catch { /* на телефоне так нельзя, но там пёс и за файлом не следит */ }
}
