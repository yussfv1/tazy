// Дело, группа, кошелёк или счёт целиком: заголовок, путь денег, объяснение и под ними таблица переводов.
import { movesOf } from '../core/ledger.js';
import { transfers } from '../core/words.js';
import { aboutWallet } from '../crypto/words.js';
import { go, goBack, select } from './app.js';
import { app, find } from './state.js';
import { el } from './dom.js';
import { explainBox } from './explain-box.js';
import { graphPane } from './graph-pane.js';
import { hound } from './hound.js';
import { icon } from './icons.js';
import { goTo } from './links.js';
import { purse } from './purse.js';
import { rowTable } from './row-table.js';
import { saveMenu } from './save-menu.js';
import { badge } from './score.js';
import { roleAndAge, strip } from './strip.js';
import { titleOf } from './titles.js';

export function detail() {
  const { focus } = app;
  if (app.tab === 'cases' && app.list === 'wallet' && !app.crypto?.wallets?.length)
    return nothing('sniff', 'Здесь пёс покажет, как деньги ушли из банка на кошелёк.');
  if (!focus)
    return app.tab === 'cases'
      ? nothing('sleep', 'Дел нет, пёс отдыхает.',
        el('button', { type: 'button', onclick: () => go('rows') }, 'Открыть переводы'))
      : nothing('sit', 'Выберите счёт слева.');
  const item = find(focus), { score, title, note, story, rows } = ABOUT[focus.type](item);
  return el('article.detail', { tabindex: -1 },
    el('div.first-screen', null,
      back(),
      el('header.head',
        { 'data-tour': 'head' },
        score === null ? purse(true) : badge(score, true),
        el('div', null, el('h1', null, title), el('p.hint', null, note)),
        saveMenu()),
      graphPane({ story, title: `${title}, ${note}` }),
      strip()),
    focus.type === 'account' && [inCases(item), explainBox(item)],
    el('section.below', null, el('h2', null, transfers(rows.length)),
      rowTable(rows, {
        onRow: row => {
          select({ type: 'row', id: row.id });
          document.querySelector('.detail')?.scrollTo({ top: 0, behavior: 'smooth' });
        },
      })));
}

const nothing = (pose, text, ...rest) => el('article.detail.nothing', null,
  el('div', null, hound(pose), el('p.hint', null, text), rest));

const ABOUT = {
  case: item => ({ score: item.score, title: item.title, note: item.when, story: item.story, rows: item.rows }),
  group: group => ({ score: group.score, title: group.title, note: group.when, story: group.story, rows: group.rows }),
  wallet: wallet => {
    const { title, when, story } = aboutWallet(wallet);
    return { score: null, title, note: when, story, rows: wallet.links.map(({ row }) => row) };
  },
  account: account => ({
    score: account.risk.score, title: account.id, note: roleAndAge(account),
    story: 'Слева те, кто платил этому счёту. Справа те, кому платил он.',
    rows: movesOf(account).sort((a, b) => b.risk.score - a.risk.score || b.time - a.time),
  }),
};

const inCases = ({ cases }) => cases.length > 0 && el('section.below', null, el('h2', null, 'Дела с этим счётом'),
  el('ul.links', null, cases.map(item => el('li', null, badge(item.score), goTo('case', item.number, item.name)))));

/** Откуда пришли. На телефоне список и дело стоят по очереди, поэтому там «назад» есть всегда. */
function back() {
  const from = app.path.at(-1);
  if (from) return el('button.quiet.back', { type: 'button', onclick: goBack }, icon('back'), nameOf(from));
  return el('button.quiet.back.narrow',
    { type: 'button', onclick: () => go(app.tab, { focus: app.focus }) },
    icon('back'),
    titleOf(app.tab));
}

export function nameOf({ tab, focus, selected }) {
  // уже стоим на этом счёте: называем дело, из которого пришли
  const target = selected && selected.id !== app.focus?.id ? selected : focus;
  if (!target || !['cases', 'accounts'].includes(tab)) return titleOf(tab);
  const item = find(target);
  return {
    case: () => item.name, group: () => item.title, row: () => `Перевод ${item.id}`, account: () => `Счёт ${item.id}`,
    wallet: () => `Кошелёк ${item.id}`,
  }[target.type]();
}
