// Пёс на рабочем столе Windows, без окна. Рисует его dog.ps1, а этот файл говорит ему, что делать.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { GALLOP, POSES } from '../../src/dog/art.js';
import { withoutSecrets } from '../../src/dog/speech.js';
import { alarmText, isNumber, splitSecrets } from '../../src/dog/talk.js';
import { tape } from './voice.mjs';

const SCRIPT = fileURLToPath(new URL('./dog.ps1', import.meta.url));
const COLORS = { coat: '#1d1b1a', light: '#e0b57e', dark: '#0a0909', collar: '#2f5bd3' }; // те же, что в styles/base.css
const HELLO = {
  kind: 'say', pose: 'sit', title: 'Теперь говорю вслух', text: 'Залаю, и сразу скажу, что случилось.', ms: 5000, buttons: [],
  aloud: 'Привет! Я Тазы.',
};
export const canSit = () => process.platform === 'win32';

/** Строка для PowerShell: русские буквы кодами, потому что кодировка консоли бывает любой. */
const asCode = letter => `\\u${letter.charCodeAt(0).toString(16).padStart(4, '0')}`;
export const lineOf = news => `${JSON.stringify(news).replace(/[\u007f-\uffff]/g, asCode)}\n`;
/** Слово или вопрос от пса: русские буквы и оттуда приходят кодами. */
export const wordOf = line => line.trim().replace(/\\u([0-9a-f]{4})/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
export const art = () => ({ kind: 'art', poses: POSES, gallop: GALLOP, colors: COLORS });

/** Слова для облачка. hide: суммы и номера счетов заменяем точками, потому что на экран могут смотреть и другие. */
export function barkOf(alarm, { hide = false } = {}) {
  const parts = alarmText(alarm).filter(part => !part.wide), known = { accounts: alarm.accounts, rows: alarm.item.rows };
  const split = text => splitSecrets(text, word => isNumber(word, known));
  const safe = text => (hide ? split(text).map(part => (part.secret ? '•••' : part.text)).join('') : text);
  const ids = phrase => split(phrase).map(part => ({ text: part.text, id: Boolean(part.secret) && !part.text.endsWith('₸') }));
  const words = `Гав! ${parts.map(part => part.strong ?? part).join('')}`;
  const title = safe(parts[0].strong), text = safe(parts.slice(1).map(part => part.strong ?? part).join('').replace(/^[\s.,:]+/, ''));
  return {
    kind: 'say', pose: 'bark', stay: true, title, text: `${text ? `${text[0].toUpperCase()}${text.slice(1)} ` : ''}Риск ${alarm.item.score} из 100.`,
    aloud: hide ? withoutSecrets(words, ids) : words, ids, // ids подскажет, какие слова в этой фразе номера счетов
    buttons: [{ word: 'open', title: 'Показать путь' }, { word: 'close', title: 'Понятно' }],
  };
}

/** Слова, которые прислало открытое приложение: ответ из чата или «слушаю вас». */
export function sayOf({ title = '', text = '', ms = 7000, calm = false }) {
  if (calm) return { kind: 'calm' };
  const short = (words, most) => { const line = String(words); return line.length > most ? `${line.slice(0, most - 1).trimEnd()}…` : line; };
  // вслух уже говорит само приложение
  return {
    kind: 'say', pose: 'sit', title: short(title, 220), text: short(text, 160), ms: Math.min(60_000, Number(ms) || 7000), buttons: [], aloud: '',
  };
}

/** Позвать пса на стол. on(слово): press хотят спросить голосом, ask:вопрос напечатали его, open показать путь,
 * close понятно, leave ушёл. tell(новость) передаёт ему, что случилось. */
export function sitDown(on) {
  const child = spawn(
    'powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT],
    { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }
  );
  const record = tape();
  let here = true, trouble = '', loud = false; // loud: в меню пса включили «Говорить вслух»
  child.stdin.on('error', () => {}); // пёс уже ушёл
  child.stderr.on('data', part => { trouble += part; });
  child.on('error', () => { here = false; on('broken'); });
  child.on('exit', code => { if (here && code) on('broken', trouble); here = false; });
  const tell = ({ aloud, ids, ...news }) => {
    if (here) child.stdin.write(lineOf(loud && aloud ? { ...news, sound: record(aloud, ids) } : news));
  };
  createInterface({ input: child.stdout }).on('line', line => {
    const word = wordOf(line);
    if (word !== 'loud' && word !== 'mute') return on(word);
    loud = word === 'loud';
    if (loud) tell(HELLO);
  });
  tell(art());
  return { tell, leave: () => child.stdin.end() };
}
