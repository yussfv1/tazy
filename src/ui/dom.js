// Маленький помощник вместо фреймворка: создаёт элементы страницы.
// Всё из файла попадает на экран только как текст, поэтому чужая разметка в CSV не сработает.

const SVG = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set([
  'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'text', 'tspan', 'line', 'defs', 'marker', 'title',
  'linearGradient', 'stop',
]);

/**
 * el('button.main', { onclick: save }, 'Сохранить')
 * Первое слово это тег, дальше через точку классы. Свойства на «on» становятся обработчиками.
 */
export function el(name, props, ...children) {
  const [tag, ...classes] = name.split('.');
  const node = SVG_TAGS.has(tag) ? document.createElementNS(SVG, tag) : document.createElement(tag);
  if (classes.length) node.setAttribute('class', classes.join(' '));

  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.classList.add(...value.split(' ').filter(Boolean));
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false));
  return node;
}

/** Заменить всё содержимое узла. */
export function fill(node, ...children) {
  node.replaceChildren(...children.flat(Infinity).filter(Boolean));
  return node;
}

/**
 * Перерисовать кусок страницы и вернуть фокус на ту же кнопку. Иначе с клавиатуры после каждого нажатия пришлось
 * бы начинать сначала.
 */
export function keepFocus(box, redraw) {
  const active = box.contains(document.activeElement) && document.activeElement !== box ? document.activeElement : null;
  const name = node => node.getAttribute('aria-label') ?? node.textContent;
  const same = active && (() => [...box.querySelectorAll(active.tagName)]);
  const place = same?.().indexOf(active);
  redraw();
  if (!active || active.isConnected) return;
  const now = same();
  (now.find(node => name(node) === name(active)) ?? now[place])?.focus({ preventScroll: true });
}

/** Группа кнопок, из которых выбрана одна. options: [{ id, title, count }] */
export function choice(label, options, current, onPick) {
  return el('div.choice', { role: 'group', 'aria-label': label }, options.map(option =>
    el('button', { type: 'button', 'aria-pressed': String(option.id === current), onclick: () => onPick(option.id) },
      option.title, option.count === undefined ? null : el('span.count', null, String(option.count)))));
}

/** Рисунок из готовой разметки: пёс, знак приложения. Чужих данных в такой разметке не бывает. */
export function drawing(markup, viewBox, style = 'svg.dog-art', props = {}) {
  const svg = el(style, { viewBox, 'aria-hidden': 'true', ...props });
  svg.innerHTML = markup;
  return svg;
}

/** Телефон: список и дело стоят на экране по очереди. */
export const narrow = () => matchMedia('(max-width: 759px)').matches;

const waiting = [];
/** Выполнить, когда экран уже стоит на странице и у него есть размеры. */
export const whenShown = callback => { waiting.push(callback); };
/** Экран поставили на страницу: выполняем всё, что его ждало. */
export const shown = () => { for (const callback of waiting.splice(0)) callback(); };

/** Скачать текст или готовую картинку как файл. Всё происходит в браузере, на сервер ничего не уходит. */
export function download(name, content) {
  const file = content instanceof Blob ? content : new Blob([content], { type: 'text/csv;charset=utf-8' });
  const link = el('a', { href: URL.createObjectURL(file), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Номер счёта пришёл из чужого файла: в имени скачанного файла оставляем только буквы и цифры. */
export const fileName = id => String(id).replace(/[^\p{L}\d-]/gu, '_');
