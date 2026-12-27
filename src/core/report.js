// Блокнот пса: сюда признаки записывают причины и дела.
export class Report {
  reasons = new Map(); // номер операции → [{ sign, weight, text }]
  cases = [];          // найденные схемы целиком
  taken = new Set();   // операции, которые уже вошли в какое-то дело

  /** Записать причину к одной операции. */
  note(row, sign, weight, text) {
    if (!this.reasons.has(row.id)) this.reasons.set(row.id, []);
    this.reasons.get(row.id).push({ sign, weight, text });
  }

  /** Открыть дело: несколько операций одной схемы. */
  open(kind, rows, extra = {}) {
    const ordered = [...rows].sort((a, b) => a.time - b.time); // в одну минуту остаётся порядок, в котором шли деньги
    ordered.forEach(row => this.taken.add(row.id));
    const item = { kind, rows: ordered, ...extra };
    this.cases.push(item);
    return item;
  }

  /** Дописать в уже открытое дело переводы, которые нашлись позже. */
  extend(item, rows) {
    for (const row of rows) this.taken.add(row.id);
    item.rows = [...item.rows, ...rows].sort((a, b) => a.time - b.time);
  }

  isTaken(row) {
    return this.taken.has(row.id);
  }

  has(row, sign) {
    return (this.reasons.get(row.id) ?? []).some(reason => reason.sign === sign);
  }
}
