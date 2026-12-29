// Сам сторож: смотрит на файл, видит новые переводы и лает. Про почту, пса на столе и вопросы человеку этот файл не знает.
import { analyze } from '../../src/core/analyze.js';
import { aboutGaps } from '../../src/core/csv.js';
import { printOf } from '../../src/core/ledger.js';
import { Duty } from '../../src/dog/duty.js';

const TROUBLE = {
  ENOENT: 'файл пропал: его удалили или переименовали', EBUSY: 'файл занят другой программой', EACCES: 'нет доступа к файлу',
  EPERM: 'нет доступа к файлу',
};

const named = problems => problems.map(({ name, error }) => `${name}: ${error}`).join(' ');

export class Guard {
  /** place: за чем следим, limit: с какой оценки лаять. on.rows([{ row, score, bark }]), on.bark(тревоги),
   *  on.moved(again): файл изменился, again(тревога) скажет, что пёс думает о ней теперь, on.trouble(слова) */
  constructor(place, { limit = 70, on }) { Object.assign(this, {
    place, limit, on, duty: null, rows: [], version: 1, came: 0, barked: 0, said: '', gaps: '', lost: 0, blind: 0, away: false,
  }); }

  /** Первый взгляд: всё, что уже лежит в файле, считаем прошлым и не лаем. */
  async start() {
    const empty = { rows: [], problems: [], absent: [], lost: 0, blind: 0 }; // папка пока пустая
    const { rows, problems, absent, lost, blind } = await this.place.look() ?? empty;
    if (!rows.length && problems.length) throw new Error(problems[0].error);
    this.trouble(named(problems));
    Object.assign(this, { lost, blind });
    this.gaps = aboutGaps(absent);
    this.duty = new Duty(rows, this.limit);
    this.rows = rows;
    return { count: rows.length, found: rows.length ? analyze(rows).cases.length : 0 };
  }

  /** Посмотреть ещё раз. Файл могут как раз сохранять, поэтому любая беда здесь временная. */
  async look() {
    try {
      const news = await this.place.look();
      if (news) {
        this.trouble(named(news.problems));
        Object.assign(this, { lost: news.lost, blind: news.blind });
        this.sniff(news.rows);
      } else if (this.away) this.said = ''; // файл вернулся: если пропадёт снова, скажем снова
      this.away = false;
    } catch (problem) {
      this.away = true;
      this.trouble(TROUBLE[problem.code] ?? problem.message);
    }
  }

  sniff(rows) {
    const fresh = rows.filter(row => !this.duty.known.has(printOf(row))), alarms = this.duty.reread(rows);
    const barks = new Set(alarms.flatMap(({ item }) => item.rows.map(row => row.id)));
    this.rows = rows;
    this.version++;
    this.came += fresh.length;
    this.barked += alarms.length;
    this.on.moved?.(alarm => this.duty.again(alarm));
    if (fresh.length) this.on.rows(fresh.map(row => ({ row, score: this.duty.scoreOf(row.id), bark: barks.has(row.id) })));
    if (alarms.length) this.on.bark(alarms);
  }

  /** О беде говорим один раз, а не каждые три секунды. */
  trouble(text) {
    if (text && text !== this.said) this.on.trouble(text);
    this.said = text;
  }

  /** Сколько всего было с прошлого раза: для утреннего письма. lost: сколько строк сейчас с ошибкой. blind: сколько таблиц не читаются совсем. */
  take() {
    const { came, barked, lost, away } = this, blind = Math.max(this.blind, Number(away));
    this.came = this.barked = 0;
    return { came, barked, lost, blind };
  }
}
