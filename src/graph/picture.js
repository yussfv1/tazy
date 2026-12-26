// Что показать на графе: какие счета, в каком столбце, какие связи. Про экран и координаты этот файл не знает.
// Столбец (layer) это шаг денег: слева те, от кого пришло, справа те, кому ушло.

const MAX_RISKY = 14; // рискованных соседей показываем почти всех
const CALM = { account: [7, 3], case: [2] }; // а спокойных понемногу, остальных прячем в кружок «ещё»

/** Дело целиком: все его счета по шагам. neighbours добавляет тех, с кем они связаны. */
export function caseGraph(result, item, neighbours = false) {
  const picture = new Picture(result, [item]);
  for (const [id, layer] of caseLayers(item.rows)) picture.add(id, layer, 'main');
  if (neighbours) {
    for (const id of item.accounts) {
      const { layer } = picture.nodes.get(id);
      picture.addPartners(id, layer, -1, CALM.case[0], () => 'up');
      picture.addPartners(id, layer, +1, CALM.case[0], () => 'down');
    }
  }
  return picture.finish(item.kind === 'ring' ? 'ring' : 'columns');
}

/** Счёт и его соседи на один или два шага: откуда деньги пришли и куда ушли дальше. */
export function accountGraph(result, id, steps = 1) {
  const picture = new Picture(result, result.accounts.get(id).cases);
  picture.add(id, 0, 'main');
  for (const direction of [-1, +1]) {
    let border = [id];
    for (let step = 1; step <= steps; step++) {
      border = border.flatMap(from => picture.addPartners(from, direction * (step - 1), direction, CALM.account[step - 1],
        (risky, i) => (risky ? 'main' : i % 2 ? 'up' : 'down'), step === 1));
    }
  }
  return picture.finish('columns');
}

class Picture {
  nodes = new Map();
  hidden = [];

  constructor(result, cases) {
    this.accounts = result.accounts;
    this.cases = cases;
    this.hot = new Set(cases.flatMap(item => item.rows.map(row => row.id)));
  }

  add(id, layer, place, parent = null) {
    this.nodes.set(id, { id, account: this.accounts.get(id), layer, place, parent });
  }

  /** Добавить тех, кто платил счёту (direction −1), или тех, кому платил он (+1). Вернёт новых. */
  addPartners(id, layer, direction, calmLimit, placeOf, balance = false) {
    const all = partners(this.accounts.get(id), direction, this.hot)
      .filter(partner => !this.nodes.has(partner.id))
      .filter(partner => !balance || partner.risky || partner.amount >= partner.back);
    const risky = all.filter(partner => partner.risky).slice(0, MAX_RISKY);
    const calm = all.filter(partner => !partner.risky);
    const shown = [...risky, ...calm.slice(0, calmLimit)], rest = calm.slice(calmLimit);

    shown.forEach((partner, i) => this.add(partner.id, layer + direction, placeOf(partner.risky, i - risky.length), id));
    if (rest.length === 1) this.add(rest[0].id, layer + direction, placeOf(false, calmLimit), id);
    else if (rest.length) {
      this.hidden.push({
        id: `more ${id} ${direction}`, count: rest.length, amount: rest.reduce((sum, partner) => sum + partner.amount, 0),
        layer: layer + direction, place: placeOf(false, calmLimit), parent: id, direction,
      });
    }
    return shown.map(partner => partner.id);
  }

  finish(shape) {
    const links = new Map();
    for (const { account } of this.nodes.values()) {
      for (const row of account.out) {
        if (!this.nodes.has(row.to) || row.to === row.from) continue;
        const key = `${row.from} ${row.to}`;
        if (!links.has(key)) links.set(key, { key, from: row.from, to: row.to, rows: [], hot: [] });
        links.get(key).rows.push(row);
        if (this.hot.has(row.id)) links.get(key).hot.push(row);
      }
    }
    const route = (this.cases[0]?.rows ?? []).filter(row => links.has(`${row.from} ${row.to}`));
    return { shape, nodes: [...this.nodes.values()], hidden: this.hidden, links: [...links.values()], route, case: this.cases[0] ?? null };
  }
}

/** Соседи счёта с одной стороны: рискованные первыми, потом по сумме. */
function partners(account, direction, hot) {
  const groups = new Map();
  const collect = (rows, key, field) => {
    for (const row of rows) {
      const id = row[key];
      if (id === account.id) continue;
      if (!groups.has(id)) groups.set(id, { id, amount: 0, back: 0, count: 0, risky: false });
      const group = groups.get(id);
      group[field] += row.amount;
      if (field === 'amount') group.count++;
      if (field === 'amount' && hot.has(row.id)) group.risky = true;
    }
  };
  collect(direction < 0 ? account.in : account.out, direction < 0 ? 'from' : 'to', 'amount');
  collect(direction < 0 ? account.out : account.in, direction < 0 ? 'to' : 'from', 'back');
  return [...groups.values()].filter(group => group.count).sort((a, b) => b.risky - a.risky || b.amount - a.amount);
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
