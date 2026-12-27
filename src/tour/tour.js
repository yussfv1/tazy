// Обучение: сначала короткое вступление, потом одно настоящее дело из примера своими руками, а потом знакомство с псом.
// Если у человека открыт свой файл, прячем его на это время и возвращаем в конце.
import { bringBack, onOpen, openExample, putAside } from '../ui/files.js';
import { app } from '../ui/state.js';
import { chooseFile } from '../ui/file-button.js';
import { pausePost } from '../ui/post-watch.js';
import { coach } from './coach.js';
import { playFilm } from './film.js';
import { dogLesson } from './dog-steps.js';
import { caseLesson } from './steps.js';
import { readStory } from './story.js';

const STORE = 'tazy-obuchenie'; // в браузере помним только то, что обучение уже показывали
let busy = false, film = null;
onOpen(() => film?.close()); // открыли файл посреди вступления: он важнее

/** Человек открыл приложение впервые. Если он сразу открыл файл, не мешаем. */
export function firstTime() {
  try { return !localStorage.getItem(STORE) && !app.result && !app.busy; } catch { return false; }
}
const remember = () => { try { localStorage.setItem(STORE, 'да'); } catch { /* браузер не даёт хранить, значит покажем ещё раз */ } };

export async function startTour() {
  if (busy) return;
  busy = true;
  const story = await readStory().catch(problem => {
    console.warn('Вступление не показать:', problem.message);
    return null;
  });
  if (!story) return finish();
  const own = app.result && !app.example;
  film = playFilm(story, {
    onClose: finish,
    actions: [
      { title: 'Попробовать самому', main: true, onclick: practice },
      own ? { title: 'Вернуться к моему файлу' } : { title: 'Открыть свой файл', onclick: () => chooseFile() },
    ].map(action => ({ onclick: () => {}, ...action })),
  });
}

function finish() {
  busy = false;
  film = null;
  remember();
}

async function practice() {
  const own = app.result && !app.example ? putAside() : null, resume = pausePost();
  busy = true;
  await openExample();
  const back = () => { finish(); if (own) { bringBack(own); resume(); } };
  coach(caseLesson({ own }), { onEnd: more => (more ? coach(dogLesson({ own }), { onEnd: back }) : back()) });
}
