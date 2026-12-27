// Дежурство: переводы приходят один за другим, и пёс каждый раз знает только то, что уже случилось.
import { analyze } from '../core/analyze.js';
import { hour, printOf, usualAmount } from '../core/ledger.js';
import { nextStep, trailIn, trailTo, usualWait } from '../core/next.js';
import { CALM } from '../core/nose.js';

const MEMORY = 20_000; // сколько последних переводов помним, чтобы на больших файлах не тормозить

export class Duty {
  /** past: переводы, которые были до начала дежурства. threshold: с какой оценки лаять. */
  constructor(past = [], threshold = 70) {
    this.rows = past.slice(-MEMORY).map(copy);
    this.threshold = threshold; // вместе с ним hot: переводы, на которые уже можно было залаять
    this.trusted = new Set(); // переводы, про которые человек сказал «это свои»
    this.known = new Set(past.map(printOf));
  }

  /** Порог поменяли: какие дела при нём уже были громкими, посчитаем заново. */
  set threshold(limit) { this.limit = limit; this.hot = null; }
  get threshold() { return this.limit; }

  /**
   * Файл прочитали заново, rows это он весь. Что из него убрали или исправили, забываем, а новое обнюхиваем
   * как обычно.
   */
  reread(rows) {
    const now = new Set(rows.map(printOf)), stays = row => now.has(printOf(row));
    this.rows = this.rows.filter(stays);
    this.known = new Set([...this.known].filter(print => now.has(print)));
    return this.add(rows);
  }

  /**
   * Пришли новые переводы. Возвращает, на что лаять, самое опасное первым:
   * [{ item: дело, row: новый перевод, trail: след до этого места, next: когда ждать следующий шаг, late: странным
   * оказался старый перевод, accounts: счета, какими пёс их знает сейчас }]
   */
  add(rows) {
    const fresh = rows.filter(row => !this.known.has(printOf(row))).map(copy);
    if (!fresh.length) return [];
    const isNew = new Set(fresh.map(row => row.id));
    this.hot ??= hotIn(analyze(this.rows).cases, this.threshold);
    for (const row of fresh) this.known.add(printOf(row));
    this.rows = [...this.rows, ...fresh].sort((a, b) => a.time - b.time).slice(-MEMORY);

    const { cases, accounts } = analyze(this.rows);
    const waits = cases.filter(item =>
      item.kind === 'chain' && !item.rows.some(row => isNew.has(row.id))).map(item => usualWait(item.rows));
    const spare = waits.length ? waits.reduce((sum, wait) => sum + wait) / waits.length : null;

    const loud = cases.filter(item => item.score >= this.threshold && !mayBePayday(item, accounts));
    // Новый перевод бывает подсказкой к старому: вчера тот выглядел обычным, а сегодня уже нет
    const isFresh = ({ id }) => isNew.has(id) || !this.hot.has(id);
    const news = loud.filter(({ rows: own }) =>
      own.some(row => isNew.has(row.id)) || !own.some(row => this.hot.has(row.id)));
    const isOurs = ({ item, trail }) => [...item.rows, ...trail].some(row => this.trusted.has(row.id));
    const result = news
      .map(item => {
        const row = item.rows.filter(isFresh).at(-1);
        const trail = item.kind === 'chain'
          ? trailIn(item, row)
          : MOVING.has(item.kind)
          ? trailTo(row, this.rows)
          : item.rows;
        const late = !isNew.has(row.id), next = MOVING.has(item.kind) && !late ? nextStep(trail, spare) : null;
        return { item, row, trail, next, late, accounts };
      })
      .filter(alarm => !isOurs(alarm)); // деньги пошли дальше по пути, про который человек сказал «это свои»
    for (const id of hotIn(loud, this.threshold)) this.hot.add(id); // второй раз про старое не лаем
    return result;
  }

  /** Какую оценку пёс поставил переводу, когда увидел его. */
  scoreOf(id) { return this.rows.find(row => row.id === id)?.risk.score ?? null; }

  /** «Это свои» относится к переводам этой тревоги. На другую схему с тем же счётом пёс залает. */
  trust(rows) { for (const { id } of rows) this.trusted.add(id); }
  distrust(rows) { for (const { id } of rows) this.trusted.delete(id); }
}

const hotIn = (cases, threshold) =>
  new Set(cases.filter(({ score }) => score >= threshold).flatMap(({ rows }) => rows.map(({ id }) => id)));

const MOVING = new Set(['chain', 'amount', 'mixed']); // схемы, где деньги идут дальше и за ними можно успеть

/**
 * Давний счёт днём отправил с сайта крупную сумму, а сравнить её не с чем. Чаще всего так начинается зарплата,
 * поэтому пёс ждёт следующих переводов.
 * В списке дел такой перевод всё равно будет, а если деньги пойдут дальше, пёс залает на цепочку.
 */
function mayBePayday({ kind, rows: [row] }, accounts) {
  const { age, from, to } = CALM.salary;
  const office = row.channel === 'web' && row.age >= age && hour(row.time) >= from && hour(row.time) < to;
  return office && kind === 'amount' && usualAmount(accounts.get(row.from), row) === null;
}

/** Оценки пишутся прямо в перевод, поэтому работаем с копиями: на экранах приложения ничего не поменяется. */
const copy = ({ id, time, from, to, amount, channel, city, age }) => ({
  id, time, from, to, amount, channel, city, age,
});
