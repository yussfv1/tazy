// Очередь писем. Первая тревога уходит сразу, следующие не чаще раза за PAUSE: десять тревог подряд придут одним письмом.
// Нет связи, значит письмо не потерялось: пробуем снова.
import { Alarms } from '../../src/dog/alarms.js';
import { alarmLetter } from './letters.mjs';

const PAUSE = 120_000, AGAIN = 30_000;

export class Postbox {
  /** send(письмо) отправляет или бросает ошибку, onNews({ letter, problem }) рассказывает человеку, что вышло. */
  constructor({ send, onNews = () => {}, numbers = false, pause = PAUSE, now = Date.now }) {
    Object.assign(this, { send, onNews, numbers, pause, now, next: -Infinity, busy: false, letters: [], told: new Set() });
    this.alarms = new Alarms();
  }

  /** Пёс залаял. Если деньги пошли дальше, пока письмо ждало, в нём будет последнее, что известно. */
  bark(news) { this.alarms.add(news); }
  /** Файл изменился, а письмо ещё ждёт: пишем то, что пёс думает теперь. Всё объяснилось, значит писать незачем. */
  refresh(again) { this.alarms.refresh(again); }
  /** Письмо не о тревоге, например утреннее. */
  write(letter) { this.letters.push(letter); }

  /** Отправить, если есть что и пора. Зовём раз в несколько секунд. */
  async tick() {
    if (this.busy || this.now() < this.next) return;
    const [first] = this.letters, barks = [...this.alarms.list];
    if (!first && !barks.length) return;
    const letter = first ?? alarmLetter(barks, { numbers: this.numbers, told: this.told });
    this.busy = true;
    try {
      await this.send(letter);
      if (first) this.letters.shift(); else this.done(barks);
      this.onNews({ letter });
    } catch (problem) {
      this.next = this.now() + AGAIN;
      this.onNews({ letter, problem });
    } finally { this.busy = false; }
  }

  done(barks) {
    this.alarms.list = this.alarms.list.filter(alarm => !barks.includes(alarm)); // пока письмо шло, тревога могла обновиться
    for (const { item, trail } of barks) for (const row of [...item.rows, ...trail]) this.told.add(row.id);
    this.next = this.now() + this.pause;
  }
}
