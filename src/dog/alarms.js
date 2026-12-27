// Очередь тревог. Новая не вытесняет ту, над которой человек сейчас думает, а закрыть тревогу может только он сам.
export class Alarms {
  list = [];

  /** news: то, что вернул Duty.add(). Если деньги пошли дальше по знакомому следу, обновляем прежнюю тревогу. */
  add(news) {
    for (const alarm of news) {
      const ids = rowsOf(alarm), known = this.list.findIndex(old => [...rowsOf(old)].some(id => ids.has(id)));
      if (known < 0) this.list.push(alarm); else this.list[known] = alarm;
    }
  }

  /** Перевод исправили или убрали из файла: тревога о нём больше не нужна. */
  keep(test) { this.list = this.list.filter(({ item }) => item.rows.every(test)); }

  get current() { return this.list[0] ?? null; }
  get waiting() { return Math.max(0, this.list.length - 1); }

  close() { return this.list.shift(); }
  reopen(alarm) { this.list.unshift(alarm); }
  next() { this.list.push(this.list.shift()); }
}

const rowsOf = ({ item, trail }) => new Set([...item.rows, ...trail].map(row => row.id));
