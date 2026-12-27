// Пёс сторожит файл: раз в несколько секунд смотрит, не дописали ли в него новые переводы. Сам в файл ничего не пишет.
import { readTransactions } from '../core/csv.js';
import { decodeFile } from '../core/table.js';

const PAUSE = 3000;

/** Chrome и Edge дают ручку файла, по ней видно изменения. В других браузерах файл читается только один раз. */
export const canWatch = () => 'showOpenFilePicker' in window;

/** Человек выбирает файл. null, если передумал. */
export async function pickFile() {
  try {
    const [handle] = await window.showOpenFilePicker({
      types: [{ description: 'Таблица с переводами', accept: { 'text/csv': ['.csv'] } }],
    });
    return handle;
  } catch (problem) {
    if (problem.name === 'AbortError') return null;
    throw problem;
  }
}

/**
 * onRows(все строки файла, сколько из них пропустили, первая ошибка, каких колонок нет) зовём, когда файл изменился.
 * onTrouble(текст), когда прочитать не получилось.
 * clock: чьими часами пользоваться. Возвращает функцию, которая останавливает слежку.
 */
export function watchFile(handle, { onRows, onTrouble, clock = window }) {
  // last: какой файл прочитали, failed: сколько раз подряд не смогли
  let timer = 0, last = null, failed = 0, over = false;
  const look = async () => {
    try {
      const file = await handle.getFile(), mark = `${file.size} ${file.lastModified}`;
      if (mark !== last) {
        const { rows, error, problemCount, problems, absent } = readTransactions(decodeFile(await file.arrayBuffer()));
        if (over) return;
        if (!error) { last = mark; failed = 0; onRows(rows, problemCount, problems, absent); }
        // может быть, файл как раз сохраняют, поэтому жалуемся, только если и через три секунды не прочитали
        else {
          last = null;
          if (++failed > 1) onTrouble(`Не могу прочитать файл, новых переводов пока не вижу. ${error}`);
        }
      }
    } catch (problem) {
      last = null; // файл вернётся, и мы прочитаем его заново
      const gone = problem.name === 'NotFoundError';
      if (!over)
        onTrouble(
          gone ? 'Файл пропал: его удалили или переименовали.' : 'Файл сейчас не открывается. Попробую ещё раз.');
    }
    if (!over) timer = clock.setTimeout(look, PAUSE);
  };
  look();
  return () => { over = true; clock.clearTimeout(timer); };
}
