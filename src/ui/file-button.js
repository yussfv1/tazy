// Открыть файл с переводами. Edge и Chrome дают ручку файла, и пёс потом заметит в нём новые строки. Остальным
// хватает обычного выбора.
import { canWatch, pickFile } from '../dog/watch-file.js';
import { openFile, openHandle } from './files.js';
import { el } from './dom.js';

export async function chooseFile(tab) {
  if (!canWatch()) return plainChoice(tab);
  let handle;
  try { handle = await pickFile(); } catch { return plainChoice(tab); }
  if (handle) await openHandle(handle, tab);
}

function plainChoice(tab) {
  const input = el('input', {
    type: 'file',
    accept: '.csv,text/csv',
    onchange: () => input.files[0] && openFile(input.files[0], null, tab),
  });
  input.click();
}
