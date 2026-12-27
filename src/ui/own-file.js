// Файлы самого приложения: два примера. В сборке одним файлом они лежат прямо на странице, иначе берём их рядом,
// из папки data.
import { decodeFile } from '../core/table.js';

export async function ownFile(path) {
  const inside = document.getElementById(path);
  if (inside) return inside.textContent;
  const answer = await fetch(path);
  if (!answer.ok) throw new Error(`Нет файла ${path}`);
  return decodeFile(await answer.arrayBuffer());
}
