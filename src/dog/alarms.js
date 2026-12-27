// Очередь тревог. Новая не вытесняет ту, над которой человек сейчас думает, а закрыть тревогу может только он сам.
export class Alarms {
  list = [];

  /**
   * news: то, что вернул Duty.add(). Если деньги пошли дальше по знакомому следу, обновляем прежнюю тревогу.
   * Телепорт и цепочка с одним общим переводом это две разные тревоги.
   */
  add(news) {
    for (const alarm of news) {
      const ids = idsOf(alarm), known = this.list.findIndex(old =>
        isSameKind(old.item.kind, alarm.item.kind) && [...idsOf(old)].some(id => ids.has(id)));
      if (known < 0) this.list.push(alarm); else this.list[known] = alarm;
    }
  }

  /** Новые переводы могли поменять и старую тревогу. again: что пёс думает о ней теперь, null, если всё объяснилось. */
  refresh(again) { this.list = this.list.map(again).filter(Boolean); }

  /** Перевод исправили или убрали из файла: тревога о нём больше не нужна. */
  keep(test) { this.list = this.list.filter(({ item }) => item.rows.every(test)); }

  get current() { return this.list[0] ?? null; }
  get waiting() { return Math.max(0, this.list.length - 1); }

  close() { return this.list.shift(); }
  reopen(alarm) { this.list.unshift(alarm); }
  next() { this.list.push(this.list.shift()); }
}

/** Крупный перевод бывает началом цепочки, а цепочка с ветками может оказаться ромбом: это всё один след. */
const TRAIL = new Set(['amount', 'mixed', 'chain', 'diamond']);
const isSameKind = (a, b) => a === b || (TRAIL.has(a) && TRAIL.has(b));

/** Все переводы тревоги: и дело, и путь до него. */
export const rowsOf = ({ item, trail }) => [...new Set([...item.rows, ...trail])];
const idsOf = alarm => new Set(rowsOf(alarm).map(row => row.id));
