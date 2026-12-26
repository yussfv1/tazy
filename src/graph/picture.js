// Что показать на графе: какие счета, на каком шаге, какие связи. Про экран и координаты этот файл не знает.
//
// layer  шаг денег: слева те, от кого пришло, справа те, кому ушло
// place  main: счёт из дела; calm: спокойный сосед в том же столбце;
//        above, below, outer: сосед рядом со своим счётом (сверху платил он, снизу платили ему, сбоку «ещё столько-то»)

const MAX_RISKY = 14;       // соседей из дела показываем почти всех
const CALM_BY_STEP = [7, 3]; // спокойных понемногу: на первом и на втором шаге
const CALM_NEAR = 2;        // и рядом с каждым счётом дела

/** Дело целиком: все его счета по шагам. neighbours добавляет тех, с кем они связаны. */
export function caseGraph(result, item, neighbours = false) {
  const picture = new Picture(result, [item]);
  const layers = caseLayers(item.rows), steps = [...layers.values()];
  for (const [id, layer] of layers) picture.add(id, layer, 'main');
  if (!neighbours) return picture.finish(shapeOf(item));

  for (const [id, layer] of layers) {
    const alone = item.kind === 'ring' || steps.filter(step => step === layer).length === 1;
    if (alone) {
      picture.addPartners(id, layer, -1, CALM_NEAR, () => 'above');
      picture.addPartners(id, layer, +1, CALM_NEAR, () => 'below');
    } else if (layer === Math.min(...steps)) picture.addCount(id, layer, -1);
    else if (layer === Math.max(...steps)) picture.addCount(id, layer, +1);
  }
  return picture.finish(shapeOf(item));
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

const shapeOf = item => (item.kind === 'ring' ? 'ring' : 'columns');

/** Счёт и его соседи на один или два шага: откуда деньги пришли и куда ушли дальше. */
export function accountGraph(result, id, steps = 1) {
  const picture = new Picture(result, result.accounts.get(id).cases);
  picture.add(id, 0, 'main');
  for (const side of [-1, +1]) {
    let border = [id];
    for (let step = 1; step <= steps; step++) {
      border = border.flatMap(from => picture.addPartners(from, side * step, side, CALM_BY_STEP[step - 1], risky => (risky ? 'main' : 'calm'), step === 1));
    }
  }
  return picture.finish('columns');
}

class Picture {
  nodes = new Map();

  constructor(result, cases) {
    this.accounts = result.accounts;
    this.cases = cases;
    this.hot = new Set(cases.flatMap(item => item.rows.map(row => row.id)));
  }

  add(id, layer, place, parent = null, side = 0) {
    const account = this.accounts.get(id), role = this.cases.find(item => item.roles[id])?.roles[id] ?? account.role;
    this.nodes.set(id, { id, account, role, layer, place, parent, side });
  }

  /**
   * Добавить тех, кто платил счёту (side −1), или тех, кому платил он (+1). Лишних прячем в кружок «ещё».
   * balance: если люди платили друг другу, ставим соседа на ту сторону, куда ушло больше.
   */
  addPartners(id, layer, side, calmLimit, placeOf, balance = false) {
    const all = this.partners(id, side)
      .filter(partner => !this.nodes.has(partner.id) && (!balance || partner.risky || partner.amount >= partner.back));
    const risky = all.filter(partner => partner.risky).slice(0, MAX_RISKY), calm = all.filter(partner => !partner.risky);
    const extra = calm.length - calmLimit === 1 ? 1 : 0; // прятать одного незачем
    const shown = [...risky, ...calm.slice(0, calmLimit + extra)];
    shown.forEach(partner => this.add(partner.id, layer, placeOf(partner.risky), id, side));
    this.addMore(id, layer, placeOf(false), side, calm.slice(calmLimit + extra));
    return shown.map(partner => partner.id);
  }

  /** Когда счетов в столбце много, вместо соседей ставим один кружок с их числом. */
  addCount(id, layer, side) {
    const others = new Map([...this.partners(id, -1), ...this.partners(id, +1)].filter(partner => !this.nodes.has(partner.id)).map(partner => [partner.id, partner]));
    this.addMore(id, layer, 'outer', side, [...others.values()]);
  }

  addMore(parent, layer, place, side, partners) {
    if (!partners.length) return;
    const id = `more ${parent} ${side}`;
    this.nodes.set(id, { id, more: true, count: partners.length, amount: partners.reduce((sum, partner) => sum + partner.amount, 0), layer, place, parent, side });
  }

  /** Соседи счёта с одной стороны: сначала из этого дела, потом рискованные, потом по сумме. */
  partners(id, side) {
    const account = this.accounts.get(id), groups = new Map();
    const collect = (rows, key, field) => {
      for (const row of rows) {
        if (row[key] === id) continue;
        if (!groups.has(row[key])) groups.set(row[key], { id: row[key], amount: 0, back: 0, risky: false, high: this.accounts.get(row[key]).risk.score >= 70 });
        const group = groups.get(row[key]);
        group[field] += row.amount;
        if (field === 'amount' && this.hot.has(row.id)) group.risky = true;
      }
    };
    collect(side < 0 ? account.in : account.out, side < 0 ? 'from' : 'to', 'amount');
    collect(side < 0 ? account.out : account.in, side < 0 ? 'to' : 'from', 'back');
    return [...groups.values()].filter(group => group.amount).sort((a, b) => b.risky - a.risky || b.high - a.high || b.amount - a.amount);
  }

  finish(shape) {
    const links = new Map(), route = (this.cases[0]?.rows ?? []).filter(row => this.nodes.has(row.from) && this.nodes.has(row.to));
    const put = (from, to, rows, hot, both = false) => links.set(`${from} ${to}`, { key: `${from} ${to}`, from, to, rows, hot, both });

    // Подозрительные переводы: каждая стрелка отдельно
    for (const item of this.cases) {
      for (const row of item.rows) {
        if (!this.nodes.has(row.from) || !this.nodes.has(row.to)) continue;
        const link = links.get(`${row.from} ${row.to}`);
        if (!link) put(row.from, row.to, [row], [row]);
        else if (!link.hot.includes(row)) { link.rows.push(row); link.hot.push(row); }
      }
    }
    // Обычные: по одной линии между соседом и его счётом, даже если они платили друг другу
    for (const node of this.nodes.values()) {
      if (!node.parent || links.has(`${node.id} ${node.parent}`) || links.has(`${node.parent} ${node.id}`)) continue;
      const [from, to] = node.side < 0 ? [node.id, node.parent] : [node.parent, node.id];
      if (node.more) { put(from, to, [], []); continue; }
      const there = this.accounts.get(from).out.filter(row => row.to === to), back = this.accounts.get(to).out.filter(row => row.to === from);
      put(from, to, [...there, ...back], [], back.length > 0);
    }
    return { shape, nodes: [...this.nodes.values()], links: [...links.values()], route };
  }
}

/** Шаги внутри дела: по времени каждый следующий получатель встаёт правее отправителя. */
export function caseLayers(rows) {
  const layers = new Map();
  for (const row of rows) {
    if (!layers.has(row.from)) layers.set(row.from, layers.has(row.to) ? layers.get(row.to) - 1 : 0);
    const next = layers.get(row.from) + 1;
    if (!layers.has(row.to) || (layers.get(row.to) < next && row.to !== rows[0].from)) layers.set(row.to, next);
  }
  return layers;
}
