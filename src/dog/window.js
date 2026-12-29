// Окошко пса. Одно и то же стоит поверх всех программ и на странице приложения:
// размеры берёт от самого себя, поэтому его можно растягивать как угодно.
import { levelOf } from '../core/score.js';
import { SPEED } from './show.js';
import { el, fill } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { steppe } from './steppe.js';
import { isNumber, splitSecrets } from './talk.js';
import { VIEWS } from './views.js';

const FRAME = 33;       // не чаще 30 кадров в секунду
const FRAME_CALM = 90;  // когда ничего не происходит, хватает и 11
const CALM = new Set(['doze', 'note', 'quiet']);

/**
 * data: что пёс знает сейчас: { file, result, watching, looking, eyes, hide, canHear, isMarked(состояние) };
 * home(): что показывать, когда человек ничего не спросил; still: без движения, для картинки в настройках;
 * on: { sniff(вставленный текст) → состояние, ask(вопрос), hear(), press(кнопка, состояние), blind(), pause(),
 * finish(), file(перетащенный файл) }.
 */
export function dogWindow({ data, home, on = {}, still = false }) {
  const scene = steppe(), strip = showStrip(on);
  const say = el('div.say', { role: 'status' }), stage = el('div.stage'), act = el('div.do');
  const input = el('input', {
    type: 'text', placeholder: 'Спросите или вставьте номер', 'aria-label': 'Вопрос или номер счёта',
    autocomplete: 'off', spellcheck: 'false',
  });
  const eyes = el('button.icon', {
    type: 'button',
    onclick: () => (data.looking ? on.blind() : show(view.kind === 'eyes' ? home() : { kind: 'eyes' })),
  });
  const send = el('button.icon.main', { type: 'submit', 'aria-label': 'Спросить', title: 'Спросить' }, icon('send'));
  const mic = el('button.icon', { type: 'button', onclick: () => on.hear() });
  const ask = el('form.ask', { onsubmit: event => { event.preventDefault(); question(); } }, input, send, mic, eyes);
  const root = el('div.dogbox', { tabindex: -1, onkeydown: event => { if (event.key === 'Escape') show(home()); } },
    scene.svg, el('div.inside', null, strip.node, say, stage, act, ask));
  let view = home(), now = null, motionless = still, tidy = () => {}, onFrame = null;

  input.addEventListener('input', tools);
  // Номер можно вставить через Ctrl+V или перетащить в любое место окошка, даже не попадая в поле
  root.addEventListener('paste', event => { event.preventDefault(); sniff(event.clipboardData.getData('text')); });
  root.addEventListener('dragover', event => event.preventDefault());
  root.addEventListener('drop', event => {
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer.files.length) on.file?.(event); else sniff(event.dataTransfer.getData('text'));
  });
  scene.svg.addEventListener('click', event => {
    if (now?.actions?.[0].id === 'path' && event.target.closest('.trail, .nodes')) on.press('path', view);
  });

  /** Дали понюхать текст. Где в нём номера, решает хозяин окошка. */
  function sniff(text) {
    if (text.trim() && data.result) show(on.sniff(text));
  }

  /** Человек напечатал вопрос. Ответ пёс покажет сам, когда его придумает. */
  function question() {
    const text = input.value;
    input.value = '';
    tools();
    on.ask(text);
  }

  /** Пока человек печатает, вместо микрофона стоит «Спросить». */
  function tools() {
    const typed = Boolean(input.value.trim()), hears = view.kind === 'listening';
    send.hidden = !typed;
    mic.hidden = typed || !data.canHear;
    face(mic, hears ? 'stop' : 'mic', hears ? 'Я договорил' : 'Спросить голосом', hears);
    face(eyes, 'eye', data.looking ? 'Не смотреть' : 'Что я вижу', Boolean(data.looking));
  }

  function show(next) {
    view = next;
    draw();
  }

  function draw() {
    now = VIEWS[view.kind](view, data);
    root.dataset.view = view.kind;
    root.dataset.mood = now.picture.mood;
    root.toggleAttribute('data-hide', Boolean(data.hide));
    root.toggleAttribute('data-bubble', Boolean(now.bubble));
    root.toggleAttribute('data-trouble', Boolean(data.trouble) || !data.result);
    fill(say,
      now.close && el('button.close', { type: 'button', 'aria-label': 'Закрыть', onclick: () => show(home()) }, '×'),
      ...speech(now));
    fill(stage, now.seen?.length > 0 && el('div.seen', null, seenList(now.seen), el('p', null, now.note)));
    fill(act, (now.actions ?? []).map(actionButton));
    act.hidden = !now.actions;
    tools();
    layout();
  }

  /** Слова пса: заголовок с оценкой, фраза и маленькие ссылки в конце. */
  function speech({ title, score, level, text, links = [], short }) {
    const badge = score !== undefined
      && el(`span.score.${levelOf(score).id}`, { title: 'Оценка риска' }, String(score));
    const link = ({ id, title: name }, style = '') => [
      ' ', el('button.link', { type: 'button', class: style, onclick: () => on.press(id, view) }, name),
    ];
    return [
      title && el('h2', null, badge, el('span', null, words(title))),
      text && el('p', null, !title && badge, level && el('b', null, `${level} `),
        text.map(part => (
          typeof part === 'string'
            ? words(part)
            : el(part.strong ? 'b' : 'span.wide', null, words(part.strong ?? part.wide)))),
        links.map(item => link(item)), short && link(short, 'narrow'))];
  }

  function actionButton({ id, title, rest, main, tight, about }) {
    const marked = id === 'mark' && data.isMarked?.(view), name = rest ? `${title}${rest}` : about;
    return el('button',
      {
        type: 'button', class: `${main ? 'main' : ''} ${marked ? 'marked' : ''}`, 'aria-label': name, title: name,
        onclick: () => { on.press(id, view); draw(); },
      },
      marked ? 'Отмечено' : [title, rest && el(tight ? 'span.wide' : 'span.roomy', null, rest)]);
  }

  /** Список счетов, которые пёс узнал. Серые полоски вокруг номера это то, что он прочитать не может. */
  const seenList = accounts => el('ul', { tabindex: accounts.length > 3 ? 0 : null }, accounts.map(({ id, risk, role }, i) => el(
    'li',
    null,
    el('button',
      {
        type: 'button', title: role, 'aria-label': `${id}, ${role}, риск ${risk.score}`,
        onclick: () => show({ kind: 'account', id }),
      },
      el('i.bar', { style: `width:${[26, 40, 18][i % 3]}px` }), el('span', null, words(id)),
      el('i.bar', { style: `flex:${[3, 1.6, 4][i % 3]}` }), el('i.bar', { style: 'flex:1' }),
      el(`span.score.${risk.level.id}`, null, String(risk.score))))));

  /** Суммы и номера кладём отдельно: их может закрыть снег. */
  const words = text => splitSecrets(text, word => word === view.text || isNumber(word, data.result))
    .map(part => (part.secret ? el('span.secret', { tabindex: data.hide ? 0 : null }, part.text) : part.text));

  /** Сценке отдаём место между словами и кнопками. */
  function layout() {
    const W = root.clientWidth, H = root.clientHeight;
    if (!W || !H || !now) return;
    const mouth = scene.paint(
      { W, H, top: say.offsetTop + say.offsetHeight, bottom: act.offsetHeight ? act.offsetTop : ask.offsetTop },
      now.picture,
      motionless);
    say.style.setProperty('--mouth', `${(mouth ?? 0).toFixed(0)}px`); // хвостик облачка показывает на пса
    say.classList.toggle('alone', mouth === null);
    if (motionless) scene.tick(0, 0);
  }

  /**
   * Переезд на новое место: страница или отдельное окно. Кадры просим у того окна, где стоим: у свёрнутого сайта
   * они останавливаются.
   */
  function mount(host) {
    const place = host.ownerDocument.defaultView;
    tidy();
    host.append(root);
    root.toggleAttribute('data-above', place !== window); // поверх программ нужен только сам пёс, без пейзажа и лишних слов
    motionless = still || place.matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.classList.toggle('motionless', motionless);
    draw();

    let visible = true, before = 0, over = false;
    const size = new place.ResizeObserver(layout);
    const sight = new place.IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    tidy = () => { over = true; size.disconnect(); sight.disconnect(); };
    size.observe(root);
    sight.observe(root);
    const frame = time => {
      if (over || !root.isConnected) return;
      place.requestAnimationFrame(frame);
      if (time - before < (CALM.has(view.kind) && !onFrame ? FRAME_CALM : FRAME)) return;
      const step = Math.min(120, time - before);
      before = time;
      onFrame?.(step);
      if (visible && !motionless) scene.tick(time, step);
    };
    if (!still) place.requestAnimationFrame(frame);
  }

  return {
    root, show, mount, strip,
    refresh: draw,
    home: () => show(home()),
    get view() { return view; },
    /** Кого звать каждый кадр: так идут часы показа. null: никого. */
    set onFrame(callback) { onFrame = callback; },
  };
}

/** Кнопка со значком. Название видно, когда навели мышь, и его слышит тот, кто пользуется голосом. */
function face(button, name, title, pressed) {
  button.title = title;
  button.setAttribute('aria-label', title);
  button.setAttribute('aria-pressed', String(pressed));
  fill(button, icon(name));
}

/** Полоска показа: всё время видно, что это запись, а не настоящее время. */
function showStrip(on) {
  const face = el('b'), done = el('i'), pause = el('button.link', { type: 'button', onclick: () => on.pause() });
  const node = el('div.strip', { hidden: true },
    el('span', null, 'Показ', el('span.roomy', null, `, в ${SPEED} раз быстрее`)), pause,
    el('button.link', { type: 'button', onclick: () => on.finish() }, 'закрыть'), face, done);
  return {
    node,
    set({ time, part, button }) {
      node.hidden = false;
      if (time) face.textContent = time;
      if (part !== undefined) done.style.width = `${(part * 100).toFixed(1)}%`;
      if (button) pause.textContent = button;
    },
    hide() { node.hidden = true; },
  };
}
