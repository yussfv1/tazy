// Карточка кошелька: что совпало с банком, не случайность ли это и какие дела сюда ведут.
import { aboutMatch, aboutWallet, trace } from '../crypto/words.js';
import { after, money, plural } from '../core/words.js';
import { app, dive, walletsOf } from './app.js';
import { purse } from './purse.js';
import { el } from './dom.js';

export function walletCard(wallet, { back, advice, buttons, link }) {
  const { title, when, story, luck, ask } = aboutWallet(wallet), rest = wallet.coins.length - wallet.links.length;
  return el('article.card', { tabindex: -1 },
    back,
    el('header', null, purse(true), el('div', null, el('h2', null, title), el('p', null, when), el('p.level', null, `из файла ${app.crypto.file}`))),
    el('p.story', null, story),
    advice(ask),
    buttons('wallet', wallet.id),
    el('h3', null, 'Что совпало'),
    el('ol.rows.coins-rows', null, wallet.links.map(match => el('li', null, el('button', { type: 'button', onclick: () => dive('row', match.row.id) },
      el('span.sum', null, `${money(match.row.amount)} → ${money(match.coin.amount)}`),
      el('span.when', null, after(match.delay)),
      el('span.way', null, aboutMatch(match)))))),
    rest > 0 && el('p.hint', null, `Ещё ${plural(rest, 'перевод', 'перевода', 'переводов')} на этот кошелёк с банком не совпали.`),
    el('p', null, luck),
    wallet.cases.length > 0 && el('p.in-cases', null, 'Дела: ', wallet.cases.map((item, i) => [i > 0 && '; ', link('case', item.number, item.name)])));
}

/** Строки в карточке дела, перевода или счёта: на какой кошелёк привели эти переводы. bought: о каких деньгах речь */
export const walletLines = (rows, link, bought) => walletsOf(rows).map(({ wallet, links }) => {
  const [start, end] = trace(links, bought?.(links));
  return el('p.to-wallet', null, purse(), el('span', null, start, link('wallet', wallet.id, wallet.id), end));
});
