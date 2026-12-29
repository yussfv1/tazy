// Ночной сторож. Приложение можно закрыть: пока включён компьютер, он следит за файлом или папкой с выписками.
// Придёт опасный перевод, и пёс залает на рабочем столе и напишет вам на почту. Запуск: npm run guard
//   npm run guard -- --demo   показать на учебном дне, свой файл не нужен
//   npm run guard -- --new    ответить на вопросы заново
import { analyze } from '../src/core/analyze.js';
import { clock, dayAndClock, money, transfers } from '../src/core/words.js';
import { awakeBy, stayAwake } from './guard/awake.mjs';
import { startBridge } from './guard/bridge.mjs';
import { barkOf, canSit, sayOf, sitDown } from './guard/desk.mjs';
import { Guard } from './guard/guard.mjs';
import { firstLetter, morningLetter } from './guard/letters.mjs';
import { explain } from './guard/mail.mjs';
import { placeOf } from './guard/place.mjs';
import { Postbox } from './guard/postbox.mjs';
import { answers, mailman } from './guard/setup.mjs';
import { talker } from './guard/talk.mjs';
import { LIVE, pour, prepare } from './live.mjs';
import { openWindow } from './window.mjs';

const LOOK = 3000, MORNING = 8, SHOWN = 12; // как часто смотрим на файл, во сколько утреннее письмо, сколько новых переводов печатаем сразу
const demo = process.argv.includes('--demo');

console.log('\nТазы, ночной сторож. Работает, пока открыто это окно и включён компьютер. Остановить: Ctrl+C\n');
const settings = await answers({ demo, again: process.argv.includes('--new'), canSit: canSit(), canStay: Boolean(awakeBy(process.platform)) });
if (settings.awake) stayAwake();
const future = demo ? prepare().future : null, place = placeOf(demo ? LIVE : settings.watch);

const guard = new Guard(place, {
  limit: settings.limit,
  on: { rows: show, bark, moved: again => postbox?.refresh(again), trouble: text => console.log(`! ${text}`) },
});
let postbox = null;
const { count, found } = await guard.start();
const send = await mailman(settings.mail, firstLetter({ count, found }));
postbox = new Postbox({
  send, numbers: settings.numbers,
  onNews: ({ letter, problem }) => console.log(problem ? `! Письмо не ушло. ${explain(problem)} Попробую ещё раз.` : `✉ ${letter.subject}`),
});

let seen = { version: null, result: null };
/** Разбор всей таблицы нужен только для ответов, поэтому считаем его, когда спросили и появились новые строки. */
const talk = talker(() => {
  if (seen.version !== guard.version) seen = { version: guard.version, result: guard.rows.length ? analyze(guard.rows) : null };
  return seen.result;
});
let last = null, dog = null; // last: последняя тревога, её и откроем
const bridge = await startBridge({
  table: () => ({ name: place.name, rows: guard.rows, version: guard.version }),
  onSay: news => { dog?.tell(sayOf(news)); if (news.front) dog?.tell({ kind: 'front' }); },
});
if (settings.dog) {
  dog = sitDown(hear);
  dog.tell(sayOf({ title: 'Я на посту', text: 'Придёт опасный перевод, залаю. Нажмите на меня, если хотите спросить.', ms: 9000 }));
}
process.stdin.on('data', () => openApp({ do: 'chat' })).on('error', () => {});

console.log(`\nНа посту. В таблице ${transfers(count)}, жду новые. Enter: открыть приложение с этой таблицей.\n`);
if (guard.gaps) console.log(`${guard.gaps}\n`);
if (future) pour(future, { onEnd: () => console.log('\nУчебный день закончился. Остановить: Ctrl+C') });
let morning = nextMorning();
setInterval(async () => {
  await guard.look();
  if (Date.now() >= morning) { postbox.write(morningLetter(guard.take())); morning = nextMorning(); }
  await postbox.tick();
}, LOOK);

/** Пёс залаял: сначала показывает на столе, а письмо уходит следом. */
function bark(alarms) {
  [last] = alarms;
  postbox.bark(alarms);
  dog?.tell({ ...barkOf(last), ...(bridge.open ? { aloud: '' } : {}) }); // открытое приложение говорит вслух само
}

/** На пса нажали или выбрали что-то в его меню. */
function hear(word, trouble) {
  if (word === 'open') openApp({ do: 'show', row: last?.row.id });
  if (word === 'app') openApp({ do: 'chat' });
  if (word.startsWith('ask:')) dog?.tell(talk(word.slice(4)));
  if (word === 'press') { if (bridge.open) bridge.tell({ do: 'listen' }); else openApp({ do: 'chat' }); }
  if (word === 'leave' || word === 'broken') dog = null;
  if (word === 'broken') console.log(`! Пёс не смог сесть на рабочий стол, сторожу без него. ${trouble ?? ''}`);
}

/** Приложение уже открыто: просим его показать нужное и поднимаем наверх. Иначе открываем новое окно. */
function openApp(news) {
  if (!bridge.open) return openWindow(bridge.addressFor(news));
  bridge.tell(news);
  dog?.tell({ kind: 'front' });
}

/** Новые переводы в консоли: время, путь, сумма, риск. */
function show(rows) {
  dog?.tell({ kind: 'sniff' });
  for (const { row, score, bark: loud } of rows.slice(-SHOWN)) {
    console.log(`${clock(row.time)}  ${row.from} → ${row.to}  ${money(row.amount).padStart(12)}  риск `
      + `${String(score).padStart(2)}${loud ? '  ГАВ!' : ''}`);
  }
  if (rows.length > SHOWN) console.log(`… всего новых: ${rows.length}, последний ${dayAndClock(rows.at(-1).row.time)}`);
}

function nextMorning() {
  const time = new Date();
  if (time.getHours() >= MORNING) time.setDate(time.getDate() + 1);
  return time.setHours(MORNING, 0, 0, 0);
}
