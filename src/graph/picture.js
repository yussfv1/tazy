// Что показать на графе: какие счета, на каком шаге, какие связи. Про экран и координаты этот файл не знает.
//
// layer  шаг денег: слева те, от кого пришло, справа те, кому ушло
// place  main: счёт из дела; calm: сосед в том же столбце;
//        above, below, outer: сосед рядом со своим счётом (сверху платили ему, снизу платил он, сбоку «ещё столько-то»)
import { SUSPICIOUS } from '../core/score.js';
import { day } from '../core/words.js';

const MAX_RISKY = 14;  // рискованных соседей показываем почти всех
const CALM_NEAR = 2;   // спокойных понемногу: рядом со счётом дела
const FIRST = 8;       // столько соседей хватит с каждой стороны от выбранного счёта, иначе подписи станут мелкими
/** На втором шаге спокойных тем меньше, чем больше счетов на первом: иначе граф не влезет на экран. */
const calmSecond = parents => (parents <= 4 ? 2 : parents <= 8 ? 1 : 0);

/**
 * Дело целиком: все его счета по шагам. neighbours добавляет тех, с кем они связаны.
 * wallets: кошельки из второго файла, на которые привело это дело, [{ wallet, links }]
 */
export function caseGraph(result, item, neighbours = false, wallets = []) {
  // общая касса тоже возвращает деньги, но людей там много, поэтому её рисуем столбцами
  const picture = new Picture(result, [item]), circle = item.kind === 'ring' && !item.till && !item.hub;
  const layers = caseLayers(item.rows), steps = [...layers.values()];
  for (const [id, layer] of layers) picture.add(id, layer, 'main');
  // кольцо замкнуто, продолжать его некуда
  if (!circle) for (const { wallet, links } of wallets) {
    const layer = Math.max(...links.map(({ row }) => layers.get(row.to)));
    picture.addWallet(wallet.id, layer + 1, links);
  }
  const finish = () => ({
    ...picture.finish(circle ? 'ring' : 'columns'),
    city: item.kind === 'teleport',
  });
  if (!neighbours) return finish();

  for (const [id, layer] of layers) {
    const alone = circle || steps.filter(step => step === layer).length === 1;
    if (alone) {
      picture.addPartners(id, layer, -1, () => CALM_NEAR, () => 'above');
      picture.addPartners(id, layer, +1, () => CALM_NEAR, () => 'below');
    } else if (layer === Math.min(...steps)) picture.addCount(id, layer, -1);
    else if (layer === Math.max(...steps)) picture.addCount(id, layer, +1);
  }
  return finish();
}

/** Группа дел: общий счёт стоит в одном месте, а каждое дело пристраивается к тому, что уже нарисовано. */
export function groupGraph(result, group) {
  const picture = new Picture(result, group.cases), waiting = new Set(group.cases);
  picture.add(group.shared[0].id, 0, 'main');
  while (waiting.size) {
    const item = [...waiting].find(({ accounts }) => accounts.some(id => picture.nodes.has(id)));
    waiting.delete(item);
    const layers = caseLayers(item.rows), known = [...layers.keys()].find(id => picture.nodes.has(id));
    const shift = picture.nodes.get(known).layer - layers.get(known);
    for (const [id, layer] of layers) if (!picture.nodes.has(id)) picture.add(id, layer + shift, 'main');
  }
  return { ...picture.finish('columns'), route: group.rows };
}

/** Кошелёк и всё, что к нему привело: дела целиком, а от обычного перевода только отправитель и получатель. */
export function walletGraph(result, { id, links, cases }) {
  const trails = [
    ...cases, ...links.filter(({ row }) => !row.cases.length).map(({ row }) => ({ rows: [row], roles: {} }))
  ];
  const picture = new Picture(result, trails);
  picture.addWallet(id, 0, links);
  for (const { row } of links) {
    const layers = caseLayers(row.cases[0]?.rows ?? [row]), shift = -1 - layers.get(row.to);
    for (const [account, layer] of layers) if (!picture.nodes.has(account)) picture.add(account, layer + shift, 'main');
  }
  // Каждый след за один день: дату пишем один раз, над его началом, а у стрелок хватит времени
  const days = new Map(trails.map(({ rows }) => [rows[0].from, day(rows[0].time)]));
  const short = days.size === trails.length && trails.every(({ rows }) => day(rows[0].time) === day(rows.at(-1).time));
  if (short) for (const [account, date] of days) picture.nodes.get(account).date = date;
  return { ...picture.finish('columns', false, picture.rows), dated: short };
}

/**
 * Счёт и его соседи на один или два шага: откуда деньги пришли и куда ушли дальше.
 * near: сколько соседей показать с каждой стороны от него. Рискованных показываем и сверх этого, wallets:
 * кошельки, на которые привели его деньги
 */
export function accountGraph(result, id, { steps = 1, near = FIRST, wallets = [] } = {}) {
  const picture = new Picture(result, result.accounts.get(id).cases);
  picture.add(id, 0, 'main');
  for (const side of [-1, +1]) {
    let border = [id];
    for (let step = 1; step <= steps; step++) {
      const calm = risky => (step === 1 ? Math.max(CALM_NEAR, near - risky) : calmSecond(border.length));
      border = border.flatMap(from => picture.addPartners(from, side * step, side,
        calm,
        risky => (risky ? 'main' : 'calm'),
        step === 1));
    }
  }
  for (const { wallet, links } of wallets) picture.addWallet(wallet.id, 1, links);
  return picture.finish('columns', true);
}

class Picture {
  nodes = new Map();
  coins = []; // переводы на кошельки: рисуем их рядом с банковскими, но другим цветом, потому что это догадка

  constructor(result, cases) {
    this.accounts = result.accounts;
    this.cases = cases;
    this.rows = [...new Set(cases.flatMap(item => item.rows))].sort((a, b) => a.time - b.time);
    this.hot = new Set(this.rows);
  }

  add(id, layer, place, parent = null, side = 0) {
    const account = this.accounts.get(id), role = this.cases.find(item => item.roles[id])?.roles[id] ?? account.role;
    this.nodes.set(id, { id, account, role, layer, place, parent, side });
  }

  /** Кошелёк продолжает след. links: какие банковские переводы с ним совпали. */
  addWallet(id, layer, links) {
    if (!this.nodes.has(id))
      this.nodes.set(id, { id, wallet: true, role: 'кошелёк', layer, place: 'main', parent: links[0].row.to, side: 1 });
    for (const { coin, row, delay } of links) {
      this.coins.push({
        ...coin, from: row.to, to: id, delay, wallet: true, channel: '', risk: { score: 0, reasons: [] },
      });
    }
  }

  /**
   * Добавить тех, кто платил счёту (side −1), или тех, кому платил он (+1). Лишних прячем в кружок «ещё».
   * calmFor: сколько показать спокойных, если рискованных вот столько.
   * balance: если люди платили друг другу, ставим соседа на ту сторону, куда ушло больше.
   */
  addPartners(id, layer, side, calmFor, placeOf, balance = false) {
    const all = this.partners(id, side)
      .filter(partner => !this.nodes.has(partner.id) && (!balance || partner.risky || partner.amount >= partner.back));
    const risky = all.filter(partner => partner.risky || partner.high).slice(0, MAX_RISKY);
    const calm = all.filter(partner => !risky.includes(partner)), calmLimit = calmFor(risky.length);
    const extra = calm.length - calmLimit === 1 ? 1 : 0; // прятать одного незачем
    const shown = [...risky, ...calm.slice(0, calmLimit + extra)];
    shown.forEach(partner => this.add(partner.id, layer, placeOf(partner.risky), id, side));
    this.addMore(id, layer, placeOf(false), side, calm.slice(calmLimit + extra));
    return shown.map(partner => partner.id);
  }

  /** Когда счетов в столбце много, вместо соседей ставим один кружок с их числом. */
  addCount(id, layer, side) {
    const all = [...this.partners(id, -1), ...this.partners(id, +1)].filter(partner => !this.nodes.has(partner.id));
    const others = new Map(all.map(partner => [partner.id, partner])); // один и тот же мог и платить, и получать
    this.addMore(id, layer, 'outer', side, [...others.values()]);
  }

  addMore(parent, layer, place, side, partners) {
    if (!partners.length) return;
    const id = `more ${parent} ${side}`, high = partners.filter(partner => partner.high).length;
    this.nodes.set(id, { id, more: true, count: partners.length, high, layer, place, parent, side });
  }

  /** Соседи счёта с одной стороны: сначала из этого дела, потом рискованные, потом по сумме. */
  partners(id, side) {
    const account = this.accounts.get(id), groups = new Map();
    const collect = (rows, key, field) => {
      for (const row of rows) {
        const other = row[key];
        if (other === id) continue;
        const high = this.accounts.get(other).risk.score >= SUSPICIOUS;
        const group = groups.get(other) ?? { id: other, amount: 0, back: 0, risky: false, high };
        groups.set(other, group);
        group[field] += row.amount;
        if (field === 'amount' && this.hot.has(row)) group.risky = true;
      }
    };
    collect(side < 0 ? account.in : account.out, side < 0 ? 'from' : 'to', 'amount');
    collect(side < 0 ? account.out : account.in, side < 0 ? 'to' : 'from', 'back');
    return [...groups.values()]
      .filter(group => group.amount)
      .sort((a, b) => b.risky - a.risky || b.high - a.high || b.amount - a.amount);
  }

  /**
   * own: только связи каждого счёта со своим соседом, иначе вокруг счёта сплетаются чужие дела. Тревоги видны всегда.
   * route: по каким переводам побежит пёс.
   */
  finish(shape, own = false, route = this.cases[0]?.rows ?? []) {
    const { nodes } = this, links = new Map();
    const put = (from, to, rows, hot, both = false) => {
      const key = arrow(from, to), alarm = rows.some(row => row.risk.score >= SUSPICIOUS);
      links.set(key, { key, from, to, rows, hot, both, alarm });
      return links.get(key);
    };
    /** Подозрительный перевод ложится на стрелку, а если её ещё нет, появляется новая. */
    const addHot = row => {
      const link = links.get(arrow(row.from, row.to));
      if (!link) return put(row.from, row.to, [row], [row]);
      link.rows.push(row);
      link.hot.push(row);
      return link;
    };
    const shown = ({ from, to }) => nodes.has(from) && nodes.has(to);
    const near = row => shown(row)
      && (
        !own
          || row.risk.score >= SUSPICIOUS
          || nodes.get(row.from).parent === row.to
          || nodes.get(row.to).parent === row.from);

    // Переводы дела: каждая стрелка отдельно. usual: на кошелёк привёл обычный перевод, без всякого дела
    for (const row of this.rows.filter(near)) addHot(row).usual = !row.cases.length;
    for (const coin of this.coins.filter(near)) addHot(coin).guess = true;
    // Остальные: по одной линии между соседом и его счётом, даже если они платили друг другу
    for (const node of nodes.values()) {
      if (!node.parent || links.has(arrow(node.id, node.parent)) || links.has(arrow(node.parent, node.id))) continue;
      const [from, to] = node.side < 0 ? [node.id, node.parent] : [node.parent, node.id];
      if (node.more) { put(from, to, [], []); continue; }
      const there = this.accounts.get(from).out.filter(row => row.to === to);
      const back = this.accounts.get(to).out.filter(row => row.to === from);
      put(from, to, [...there, ...back], [], back.length > 0);
    }
    return {
      shape, nodes: [...nodes.values()], links: [...links.values()],
      route: [...route, ...this.coins].filter(near).sort((a, b) => a.time - b.time),
    };
  }
}

/**
 * Шаги внутри дела: по времени каждый следующий получатель встаёт правее отправителя. А кому деньги вернули и кто
 * потом заплатил туда же ещё раз, остаётся на месте: стрелка к нему пойдёт назад.
 */
export function caseLayers(rows) {
  const layers = new Map(), paid = new Set(), last = new Map(rows.map((row, i) => [arrow(row.from, row.to), i]));
  rows.forEach(({ from, to }, i) => {
    if (!layers.has(from)) layers.set(from, layers.has(to) ? layers.get(to) - 1 : 0);
    const next = layers.get(from) + 1, back = arrow(to, from);
    const stays = to === rows[0].from || (paid.has(back) && last.get(back) > i);
    if (!layers.has(to) || (layers.get(to) < next && !stays)) layers.set(to, next);
    paid.add(arrow(from, to));
  });
  return layers;
}

/** Имя стрелки. В номере счёта может быть пробел, поэтому через пробел склеивать нельзя. */
export const arrow = (from, to) => JSON.stringify([from, to]);
