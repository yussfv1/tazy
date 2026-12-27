// Откуда пёс узнаёт новое: следит за файлом на диске и смотрит на окно, которое ему показали.
import { Duty } from '../dog/duty.js';
import { pickFile, watchFile } from '../dog/watch-file.js';
import { lookAtWindow } from '../eyes/look.js';
import { printOf } from '../core/ledger.js';
import { isUnnamed, keepIds } from '../core/unnamed.js';
import { plural } from '../core/words.js';
import { app } from './state.js';
import { updateRows } from './app.js';
import { connect } from './files.js';
import { changed, desk, here, post, raise, remember, tell } from './desk.js';

let stopWatching = () => {}, eyes = null;

/** Следить за новыми строками открытого файла. Если он открыт без доступа к диску, просим выбрать его ещё раз. */
export async function watch(on) {
  post.trouble = '';
  desk.real.chosen = true;
  if (on && !app.handle) {
    const handle = await pickFile().catch(() => null);
    if (handle) await connect(handle, 'dog');
  }
  if (on && app.handle && app.result) {
    desk.real.duty = new Duty(app.result.rows, post.limit);
    post.watching = true;
    guard();
  } else stopGuard();
  desk.dog.home();
  tell();
}

export function guard() {
  let seen = app.result.rows; // что прочитали в прошлый раз
  stopWatching();
  stopWatching = watchFile(app.handle, {
    clock: here(),
    onTrouble: text => {
      if (post.trouble === text) return;
      post.trouble = text;
      if (desk.dog.view.kind === 'doze') desk.dog.home();
      changed();
    },
    onRows: (read, skipped, problems, absent) => {
      const rows = seen = isUnnamed(absent) ? keepIds(read, seen) : read;
      const now = new Set(rows.map(printOf));
      const stays = row => now.has(printOf(row));
      const old = app.result.rows;
      const known = new Set(old.map(printOf));
      const came = rows.filter(row => !known.has(printOf(row)));
      const news = desk.real.duty.reread(rows);
      if (came.length) remember(desk.real, came, news);
      const before = post.trouble;
      post.trouble = skipped
        ? `Не прочитал ${plural(skipped, 'строку', 'строки', 'строк')} в файле. Строка ${problems[0].line}: ${problems[0].text}.`
        : '';
      desk.real.alarms.keep(stays);
      if (rows.length !== old.length || !old.every(stays) || skipped !== app.problemCount)
        updateRows(rows, { problems, problemCount: skipped });
      raise(desk.real, news);
      // часть строк исчезла: вдруг окошко говорит как раз о них
      if (!news.length && (desk.dog.view.kind === 'doze' || !old.every(stays) || before !== post.trouble))
        desk.dog.home();
      tell();
    },
  });
}

export function stopGuard() {
  stopWatching();
  stopWatching = () => {};
  post.watching = false;
}

/** На время обучения пёс откладывает свои дела. Возвращает функцию, которая вернёт и тревоги, и слежку за файлом. */
export function pausePost() {
  const saved = { ...desk.real }, { watching } = post;
  return () => {
    Object.assign(desk.real, saved);
    if (watching) { post.watching = true; guard(); }
    desk.dog.home();
    tell();
  };
}

/** Показать псу одно окно или закрыть ему глаза. */
export async function look(on) {
  eyes?.stop();
  if (!on) return;
  post.trouble = '';
  try {
    eyes = await lookAtWindow([...app.result.accounts.keys()], {
      clock: here(),
      onSee: ids => {
        if (!post.looking) return;
        post.looking.ids = ids;
        if (['seen', 'doze'].includes(desk.dog.view.kind) && !desk.dog.view.pasted) desk.dog.home();
      },
      onEnd: reason => {
        eyes = post.looking = null;
        const text = reason === 'closed'
          ? 'Показ окна закончился.'
          : 'Не получилось разобрать картинку. Покажите окно ещё раз.';
        const next = reason === 'stopped' ? desk.home() : { kind: 'note', title: 'Больше не смотрю', text };
        if (['seen', 'doze'].includes(desk.dog.view.kind)) desk.dog.show(next);
        changed();
      },
    });
    post.looking = { ids: [], title: eyes.title };
    desk.dog.home();
  } catch (problem) {
    if (problem.name !== 'NotAllowedError') post.trouble = problem.message; // NotAllowedError: человек передумал
  }
  changed();
}
