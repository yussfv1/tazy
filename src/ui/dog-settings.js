// Настройки пса и разрешения. В браузере лежат только они, данных там нет. Все разрешения сначала выключены.
import { SUSPICIOUS } from '../core/score.js';

const STORE = 'tazy-pes', FROM = SUSPICIOUS, TO = 95;
// limit: с какой оценки лаять, ниже опасной тревог не бывает. sound: лаять ли вслух. hide: прятать ли суммы и номера. mic: можно ли слушать вопрос.
// micHere: разрешили слушать, когда слова распознавались прямо на компьютере.
// speak: отвечать ли вслух. speaker: голос устройства, а пусто это голос Тазы. Раньше поле звалось voice, своего голоса у пса тогда
// не было, и старый выбор не берём. notify: присылать ли уведомления, когда приложение свёрнуто
export const DEFAULTS = {
  limit: 70, sound: false, hide: false, mic: false, micHere: false, speak: false, speaker: '', notify: false,
};

export function savedSettings() {
  try { return checked(JSON.parse(localStorage.getItem(STORE)) ?? {}); } catch { return { ...DEFAULTS }; }
}

/** Чужим и испорченным значениям не верим: вместо них берём обычные. */
const checked = saved => Object.fromEntries(Object.entries(DEFAULTS).map(([name, usual]) => {
  const value = saved[name];
  const fits = typeof value === typeof usual && (name !== 'limit' || (value >= FROM && value <= TO));
  return [name, fits ? value : usual];
}));

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORE, JSON.stringify(checked(settings)));
  } catch { /* без хранилища настройки проживут до закрытия */ }
}

export function clearSettings() {
  try { localStorage.removeItem(STORE); } catch { /* браузер не даёт хранить, значит и стирать нечего */ }
}
