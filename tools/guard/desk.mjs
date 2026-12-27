// Пёс на рабочем столе Windows, без окна. Рисует его dog.ps1, а этот файл говорит ему, что делать.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { GALLOP, POSES } from '../../src/dog/art.js';
import { aloud } from '../../src/dog/speech.js';
import { alarmText, isNumber, splitSecrets } from '../../src/dog/talk.js';

const SCRIPT = fileURLToPath(new URL('./dog.ps1', import.meta.url));
const COLORS = { coat: '#1d1b1a', light: '#e0b57e', dark: '#0a0909', collar: '#2f5bd3' }; // те же, что в styles/base.css
export const canSit = () => process.platform === 'win32';

/** Строка для PowerShell: русские буквы кодами, потому что кодировка консоли бывает любой. */
const asCode = letter => `\\u${letter.charCodeAt(0).toString(16).padStart(4, '0')}`;
export const lineOf = news => `${JSON.stringify(news).replace(/[\u007f-\uffff]/g, asCode)}\n`;
export const art = () => ({ kind: 'art', poses: POSES, gallop: GALLOP, colors: COLORS });

/** Слова для облачка. hide: суммы и номера счетов заменяем точками, потому что на экран могут смотреть и другие. */
export function barkOf(alarm, { hide = false } = {}) {
  const parts = alarmText(alarm).filter(part => !part.wide), known = { accounts: alarm.accounts, rows: alarm.item.rows };
  const safe = text => (hide ? splitSecrets(text, word => isNumber(word, known)).map(part => (part.secret ? '•••' : part.text)).join('') : text);
  const title = safe(parts[0].strong), text = safe(parts.slice(1).map(part => part.strong ?? part).join('').replace(/^[\s.,:]+/, ''));
  return {
    kind: 'say', pose: 'bark', stay: true, title, text: `${text ? `${text[0].toUpperCase()}${text.slice(1)} ` : ''}Риск ${alarm.item.score} из 100.`,
    aloud: aloud(`Гав! ${alarmText(alarm).filter(part => !part.wide).map(part => part.strong ?? part).join('')}`, { hide }),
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

/** Позвать пса на стол. on(слово): press нажали на пса, open показать путь, close понятно, leave ушёл. tell(новость) передаёт ему, что случилось. */
export function sitDown(on) {
  const child = spawn(
    'powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT],
    { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }
  );
  let here = true, trouble = '';
  child.stdin.on('error', () => {}); // пёс уже ушёл
  child.stderr.on('data', part => { trouble += part; });
  child.on('error', () => { here = false; on('broken'); });
  child.on('exit', code => { if (here && code) on('broken', trouble); here = false; });
  createInterface({ input: child.stdout }).on('line', word => on(word.trim()));
  const tell = news => { if (here) child.stdin.write(lineOf(news)); };
  tell(art());
  return { tell, leave: () => child.stdin.end() };
}
