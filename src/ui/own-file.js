// Файлы самого приложения: два примера и голос пса. В сборке одним файлом они лежат прямо на странице, иначе берём их рядом,
// из папки data.
import { decodeFile } from '../core/table.js';

export async function ownFile(path) {
  const inside = document.getElementById(path);
  if (inside) return inside.textContent;
  const answer = await fetch(path);
  if (!answer.ok) throw new Error(`Нет файла ${path}`);
  return decodeFile(await answer.arrayBuffer());
}

/** Записи голоса. В сборке звук лежит строкой base64 в самом конце страницы, поэтому сначала ждём, пока она загрузится вся. */
export async function ownVoice(path) {
  if (document.readyState === 'loading') await new Promise(resolve => { document.addEventListener('DOMContentLoaded', resolve, { once: true }); });
  const inside = document.getElementById(path);
  if (inside) return inside.textContent;
  const answer = await fetch(path);
  if (!answer.ok) throw new Error(`Нет файла ${path}`);
  return path.endsWith('.json') ? answer.text() : new Uint8Array(await answer.arrayBuffer());
}
