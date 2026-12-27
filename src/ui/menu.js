// Кнопка, под которой открывается список действий. Закрывается по клику мимо, по Esc и после выбора.
import { icon } from './icons.js';
import { el } from './dom.js';

/**
 * face: что написано на кнопке. items: [{ title, note, icon, onclick }], пустые пропускаем.
 * up: список открывается вверх (кнопка стоит внизу экрана)
 */
export function menu(face, items, { style = 'button', up = false, label = null, id = null } = {}) {
  const list = el('div.menu-list', { role: 'menu', class: up ? 'up' : '', hidden: true }, items.filter(Boolean).map(
    item =>
    el('button', { type: 'button', role: 'menuitem', onclick: () => { close(); item.onclick(); } },
      item.icon && icon(item.icon), el('span', null, item.title, item.note && el('small', null, item.note)))));
  const button = el(style,
    {
      type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': label,
      onclick: () => (list.hidden ? open() : close()),
    },
    face);
  const box = el('div.menu', { 'data-tour': id, onkeydown: keys }, button, list);
  const outside = event => { if (!box.contains(event.target)) close(); };

  function open() {
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside);
    list.firstChild?.focus({ preventScroll: true });
  }
  function close(back = false) {
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside);
    if (back) button.focus();
  }
  function keys(event) {
    if (list.hidden) return;
    if (event.key === 'Escape') { event.stopPropagation(); close(true); }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const all = [...list.children];
    all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
  }
  return box;
}
