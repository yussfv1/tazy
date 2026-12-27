// Отметки «для проверки»: что человек выбрал сам. Из них собирается отчёт.
import { redraw } from './app.js';
import { app } from './state.js';

export const isMarked = (type, id) => app.marked.has(`${type}:${id}`);

export function setMark(type, id, on) {
  app.saved = false;
  if (on) app.marked.add(`${type}:${id}`); else app.marked.delete(`${type}:${id}`);
}

export function toggleMark(type, id) {
  setMark(type, id, !isMarked(type, id));
  redraw();
}
