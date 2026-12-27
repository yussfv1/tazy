// Номера счетов внутри фраз делаем ссылками: нажал и увидел этот счёт на графе.
import { open, select } from './app.js';
import { el } from './dom.js';

const link = (title, onclick) => el('button.link', { type: 'button', onclick }, title);

/** Показать на графе, который сейчас открыт. */
export const onGraph = (type, id, title = id) => link(title, () => select({ type, id }));
/** Перейти к другому делу, счёту или кошельку. */
export const goTo = (type, id, title = id) => link(title, () => open(type, id));

export function withLinks(text, ids, toLink = id => onGraph('account', id)) {
  // длинные вперёд: «ACC01620» не примем за «ACC0162»
  const known = [...ids].filter(id => text.includes(id)).sort((a, b) => b.length - a.length);
  if (!known.length) return text;
  const pattern = new RegExp(`(${known.map(id => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`);
  // нечётные куски это номера, между ними слова
  const parts = text.split(pattern), signAfter = i => SIGN.exec(parts[i + 1] ?? '')?.[0];
  return parts.map((part, i) => {
    if (i % 2 === 0) return i ? part.replace(SIGN, '') : part;
    return signAfter(i) ? el('span.keep', null, toLink(part), signAfter(i)) : toLink(part);
  });
}

/**
 * Точка и запятая после номера. Кнопку браузер считает отдельным блоком, и без этого знак уезжает на новую
 * строку один.
 */
const SIGN = /^[.,:;!?)»]+/;
