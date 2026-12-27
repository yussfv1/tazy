// Экран «Пёс»: поставить его поверх программ и решить, что он видит и когда лает.
import { canStandAbove } from '../dog/above.js';
import { desk } from '../dog/desk.js';
import { Duty } from '../dog/duty.js';
import { SPEED, pickShow } from '../dog/show.js';
import { slope } from '../dog/slope.js';
import { canWatch } from '../dog/watch-file.js';
import { dogWindow } from '../dog/window.js';
import { canLook } from '../eyes/look.js';
import { day } from '../core/words.js';
import { app } from './app.js';
import { fileButton } from './data-screen.js';
import { choice, el, fill } from './dom.js';
import { data, dog, forget, look, post, setHide, setLimit, setSound, stand, startShow, stopShow, watch } from './post.js';

let refresh = () => {};
/** Поменялась настройка или пёс что-то заметил: обновляем подписи, весь экран заново не рисуем. */
export const refreshDogScreen = () => refresh();

export function dogScreen() {
  const show = app.result && pickShow(app.result), parts = [topPart(show), eyesPart(show), show && barksPart(show)].filter(Boolean);
  refresh = () => { for (const part of parts) part.refresh(); };
  requestAnimationFrame(refresh);
  return el('section.page.dog-page', null, parts.map(part => part.node), app.result ? forgetPart() : emptyPart());
}

const WHAT_HE_DOES = 'Вставьте номер счёта, и пёс ответит. Увидит опасный путь денег и залает.';

/** Сверху сам пёс. Он один: или здесь, или поверх окон. */
function topPart(show) {
  const above = canStandAbove(), home = el('div.kennel'), hint = el('p.hint');
  const fail = problem => {
    console.warn(problem);
    hint.textContent = 'Окошко не открылось. Нажмите ещё раз.';
  };
  const button = el('button.main', { type: 'button', onclick: () => stand(!post.above).catch(fail) });
  const demo = el('button', { type: 'button', disabled: !show, onclick: () => (post.showing ? stopShow() : startShow()) });
  const node = el('div.above', null,
    el('div', null,
      el('h1', null, above ? 'Пёс поверх окон' : 'Пёс живёт здесь'),
      el('p.lead', null, above
        ? ['Он ляжет в маленьком окошке в углу экрана, пока вы работаете в других программах. ', WHAT_HE_DOES]
        : [WHAT_HE_DOES, ' Поверх других программ он встаёт на компьютере, в Edge или Chrome.']),
      el('div.actions', null, above && button, demo), hint),
    home);

  return { node, refresh() {
    button.textContent = post.above ? 'Вернуть пса на страницу' : 'Поставить пса поверх окон';
    demo.textContent = post.showing ? 'Закончить показ' : 'Включить показ';
    hint.textContent = post.above ? 'Пёс на посту. Вкладку можно свернуть, но не закрывайте её: пёс уйдёт вместе с ней.'
      : show ? `В показе переводы за ${day(show.from)} придут как в жизни, только в ${SPEED} раз быстрее. Пёс не знает, что будет дальше.` : '';
    home.classList.toggle('away', post.above);
    if (post.above) fill(home, el('p', null, 'Пёс ушёл в окошко поверх программ. Закройте его, и пёс вернётся сюда.'));
    else if (dog.root.parentNode !== home) { fill(home); dog.mount(home); }
  } };
}

/** Что пёс видит: картинка экрана, где закрытое засыпано снегом, и строки с настройками. */
function eyesPart(show) {
  const title = el('h2', { 'aria-live': 'polite' }), trouble = el('p.trouble', { role: 'alert' });
  const picture = desk({
    file: app.file ?? 'файл не открыт',
    rows: show ? [...show.item.rows.slice(0, 4), ...app.result.rows.slice(-2)] : app.result?.rows.slice(-6) ?? [],
    accounts: app.result?.accounts ?? new Map(),
    phone: !canStandAbove() && !canWatch(),
  });
  /** Строка с настройкой. name: какое окно на картинке подсветить, когда на строку навели. */
  const row = (name, heading, text, control) => {
    const point = () => picture.point(name), leave = () => picture.point();
    return el('li', { onpointerenter: point, onpointerleave: leave, onfocusin: point, onfocusout: leave },
      el('div', null, el('h3', null, heading), el('p', null, text)), control);
  };
  const word = (text, yes) => el('span.fixed', { class: yes ? 'yes' : '' }, text);
  const askAgain = app.result && !app.handle ? ' Браузер попросит указать файл ещё раз.' : '';

  const follow = toggle('Следить за новыми строками', ['не видит', 'видит'], on => watch(on));
  const state = word(''), share = el('button', { type: 'button', onclick: () => look(!post.looking) });
  const node = el('section', null, title,
    el('p', null, 'Всё, что под снегом, для него закрыто. Приложение ничего не отправляет в интернет.'), trouble,
    el('div.eyes', null, picture.node, el('ul.rights', null,
      row('file', 'Открытый файл', 'Он остаётся на вашем компьютере.', word(app.result ? 'видит' : 'не видит', app.result)),
      row(
        'file', 'Новые строки в этом файле',
        `Если в файл допишут переводы, пёс прочитает и их. Пока это выключено, лаять ему не на что: файл сам не меняется.${askAgain}`,
        canWatch() && app.result ? follow.node : word(canWatch() ? 'не видит' : 'только в Edge и Chrome на компьютере'),
      ),
      row(
        'mini', 'Номер, который вы вставите',
        'Пёс читает только то, что вы вставили в окошко. Что вы копируете в других программах, он не знает.',
        word('видит, когда вставите', true),
      ),
      row(
        'bank', 'Одно окно, которое вы покажете',
        ['Браузер каждый раз спросит, какое. Пёс узнаёт в нём только номера счетов из файла, остальное прочитать не может. ',
          'Картинка нигде не сохраняется.'],
        canLook() ? el('div.share', null, state, share) : word('только на компьютере'),
      ),
      row(null, 'Весь экран', 'Пёс его не берёт, даже если предложить. Почту, переписку и пароли он не видит.', word('не видит никогда')))));

  return { node, refresh() {
    title.textContent = `Сейчас пёс ${data.eyes}`;
    trouble.textContent = post.trouble;
    trouble.hidden = !post.trouble;
    picture.show({ watch: post.watching, window: Boolean(post.looking), empty: !app.result });
    follow.set(post.watching);
    state.textContent = post.looking ? 'видит номера' : 'не видит';
    state.classList.toggle('yes', Boolean(post.looking));
    share.textContent = post.looking ? 'Больше не показывать' : 'Показать окно';
    share.disabled = !app.result;
  } };
}

/** Когда пёс лает. Рядом пример тревоги: на нём видно, что меняют настройки. */
function barksPart(show) {
  const [alarm] = new Duty(show.past).add(show.rows.filter(row => row.time <= (show.item.rows[2] ?? show.item.rows.at(-1)).time));
  const place = el('div.kennel', { inert: true }), quiet = el('p.hint');
  const example = Object.create(data, { isMarked: { value: () => false } }); // образец один и тот же, что бы человек ни отметил
  const sample = alarm && dogWindow({ data: example, home: () => ({ kind: 'alarm', alarm, waiting: 0 }), still: true });
  const voice = el('div'), loudness = [{ id: false, title: 'Молча' }, { id: true, title: 'Со звуком' }];
  const drawVoice = () => fill(voice, choice('Голос', loudness, post.sound, on => { setSound(on); drawVoice(); }));
  const hide = toggle('Прятать суммы и номера', ['видно', 'под снегом'], on => { setHide(on); sample?.refresh(); });
  drawVoice();

  const onChange = limit => {
    if (limit !== post.limit) setLimit(limit);
    const silent = alarm && alarm.item.score < limit;
    quiet.textContent = silent ? `Его оценка ${alarm.item.score}, это ниже вашей границы: пёс промолчит.` : '';
  };

  const node = el('section', null, el('h2', null, 'Когда пёс лает'), el('div.barks', null,
    el('div', null,
      slope({ cases: app.result.cases, limit: post.limit, onChange }),
      option('Голос', 'Когда пёс молчит, он всё равно вскочит, а небо в окошке потемнеет.', voice),
      option('Прятать суммы и номера', 'Если за спиной могут стоять люди. Наведите мышь на снег, и под ним будет число.', hide.node)),
    sample && el('figure.sample', null, place, el('figcaption', null, `Так пёс лает на дело за ${day(show.item.start)}.`), quiet)));
  return { node, refresh() {
    hide.set(post.hide);
    if (sample && !sample.root.parentNode) sample.mount(place);
  } };
}

const option = (title, text, control) => el('div.option', null, el('div', null, el('h3', null, title), el('p', null, text)), control);

function toggle(label, [off, on], onChange) {
  const word = el('span'), box = el('input', { type: 'checkbox', role: 'switch', 'aria-label': label });
  const set = value => { box.checked = value; word.textContent = value ? on : off; };
  box.addEventListener('change', () => { set(box.checked); onChange(box.checked); });
  return { node: el('label.switch', null, word, box), set };
}

/** Забыть всё просим подтвердить: отметки человека после этого не вернуть. */
function forgetPart() {
  const box = el('div.actions'), ask = () => fill(box, el('button', { type: 'button', onclick: sure }, 'Пёс, забудь всё'));
  const sure = () => {
    fill(box,
      el('button.main', { type: 'button', onclick: forget }, 'Да, забудь'),
      el('button', { type: 'button', onclick: ask }, 'Нет, оставь'));
    box.firstChild.focus();
  };
  ask();
  return el('section.forget', null,
    el('h2', null, 'Забыть всё'),
    el('p', null, 'Пёс закроет файл и забудет ваши отметки и настройки. Сам файл останется у вас на компьютере.'),
    box);
}

const emptyPart = () => el('section.forget', null,
  el('h2', null, 'Псу нечего сторожить'),
  el('p', null, 'Откройте файл с переводами, и он возьмётся за дело.'),
  fileButton('Открыть файл', 'button.main', 'dog'));
