// Настройки пса. Только эти три и лежат в браузере, данных там нет.
const STORE = 'tazy-pes';
// с какой оценки лаять, лаять ли вслух, прятать ли суммы и номера
export const DEFAULTS = { limit: 70, sound: false, hide: false };

export function savedSettings() {
  try {
    const { limit, sound, hide } = JSON.parse(localStorage.getItem(STORE)) ?? {};
    return { limit: limit >= 40 && limit <= 95 ? limit : DEFAULTS.limit, sound: sound === true, hide: hide === true };
  } catch { return DEFAULTS; }
}

export function saveSettings({ limit, sound, hide }) {
  try {
    localStorage.setItem(STORE, JSON.stringify({ limit, sound, hide }));
  } catch { /* без хранилища настройки проживут до закрытия */ }
}

export function clearSettings() {
  try { localStorage.removeItem(STORE); } catch { /* браузер не даёт хранить, значит и стирать нечего */ }
}
