// Картинка «Что видит пёс»: ваш экран, где закрытые окна засыпаны снегом.
// Показывает то же самое, что и строки настроек рядом, поэтому для чтения вслух её пропускаем.
import { clock, money } from '../core/words.js';
import { levelOf } from '../core/score.js';
import { el } from '../ui/dom.js';
import { lying } from './drawing.js';

const HILLS = '<path fill="#a6dde5" d="M0 250C90 190 190 180 300 214C400 244 470 236 560 196C640 164 700 176 760 206V470H0Z"/><path fill="#c6ecef" d="M0 300C150 262 280 290 420 280C560 268 660 250 760 262V470H0Z"/><path fill="#fff" d="M0 350C200 320 330 346 500 330C620 320 700 324 760 318V470H0Z"/>';
// Снег внутри окна, шапка снега сверху и сугроб у подножия
const SNOW = {
  inside: '<path fill="#fff" d="M0 100V15C9 3 19 14 31 9S52 0 66 8S87 17 100 6V100Z"/><path fill="#eff8fa" d="M0 100V42C14 30 27 44 45 37S75 27 100 40V100Z"/><path fill="#e1f2f5" d="M0 100V72C20 62 40 76 60 69S88 60 100 68V100Z"/>',
  roof: '<path fill="#fff" d="M0 100C1 48 6 22 14 26S27 2 41 10S60 30 73 14S93 16 98 44L100 100Z"/>',
  base: '<path fill="#e1f2f5" d="M0 100C5 34 17 20 32 32S58 0 73 24S95 40 100 100Z"/><path fill="#fff" d="M2 100C8 54 20 44 34 54S60 30 74 48S94 62 99 100Z"/>',
};

function drawing(markup, viewBox, props) {
  const svg = el('svg', { viewBox, ...props });
  svg.innerHTML = markup;
  return svg;
}

const snow = part => drawing(SNOW[part], '0 0 100 100', { class: `snow ${part}`, preserveAspectRatio: 'none' });
const bar = flex => el('i.bar', { style: `flex:${flex}` });

function pane(name, title, state, ...content) {
  return el(`div.pane.${name}`, null,
    el('div.head', null, el('b', null, title), el('span', null, state)),
    el('div.body', null, content, snow('inside')),
    snow('roof'),
    snow('base'));
}

/** rows: несколько настоящих переводов из файла; accounts: счета, чтобы подписать риск. */
export function desk({ file, rows, accounts, phone }) {
  const cells = row => [clock(row.time), `${row.from} → ${row.to}`, money(row.amount)];
  const lines = rows.map(row => el('li', null, cells(row).map(text => el('span', null, text))));
  const seen = ['ACC0162', 'ACC0145'].filter(id => accounts.has(id)).map((id, i) => {
    const { score } = accounts.get(id).risk;
    return el('li', null, bar(1), el('b', null, id), bar(i ? 3 : 2), bar(1), el(`span.badge.${levelOf(score).id}`, null, String(score)));
  });
  const state = el('span'), bank = el('span');
  const node = el('div.desk', { 'aria-hidden': 'true', class: phone ? 'phone' : '' },
    drawing(HILLS, '0 0 760 470', { class: 'wallpaper', preserveAspectRatio: 'xMidYMax slice' }),
    pane('file', file, state, el('ul.lines', null, lines.slice(0, 4)), el('ul.lines.new', null, lines.slice(4))),
    pane('mail', 'Почта', 'не видит'),
    pane('bank', phone ? 'Банк' : 'Банковская программа', bank,
      el('ul.lines.names', null, el('li', null, bar(2), bar(3), bar(1)), seen, el('li', null, bar(3), bar(1), bar(2)))),
    pane('chat', 'Переписка', 'не видит'),
    !phone && el('div.mini', null,
      drawing(
        `<path fill="#d3f0f3" d="M0 0H116V94H0Z"/><path fill="#a6dde5" d="M0 40C30 24 50 34 74 28S104 20 116 26V94H0Z"/><path fill="#fff" d="M0 48C40 42 80 50 116 44V94H0Z"/><g transform="translate(44 76) scale(.56)">${lying()}</g>`,
        '0 0 116 94', { preserveAspectRatio: 'xMidYMax slice' },
      )),
    !phone && el('div.taskbar', null, el('i'), el('i'), el('i'), el('i')));

  /** Снег сходит с того, что человек открыл, и снова ложится, когда закрыл. */
  function show({ watch, window, empty }) {
    node.classList.toggle('watch', watch && !empty);
    node.classList.toggle('window', window && !empty);
    node.classList.toggle('empty', empty);
    state.textContent = empty ? 'не видит' : 'видит';
    bank.textContent = window && !empty ? 'видит только номера' : 'не видит';
  }
  return { node, show, point: name => { node.dataset.point = name ?? ''; } };
}
