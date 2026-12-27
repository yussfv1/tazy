// Дежурство: переводы приходят один за другим, и пёс каждый раз знает только то, что уже случилось.
import { analyze } from '../core/analyze.js';
import { hour, printOf, usualAmount } from '../core/ledger.js';
import { nextStep, trailTo, usualWait } from '../core/next.js';
import { CALM } from '../core/nose.js';

const MEMORY = 20_000; // сколько последних переводов помним, чтобы на больших файлах не тормозить

export class Duty {
  /** past: переводы, которые были до начала дежурства. threshold: с какой оценки лаять. */
  constructor(past = [], threshold = 70) {
    this.rows = past.slice(-MEMORY).map(copy);
    this.threshold = threshold;
    this.trusted = new Set(); // счета, про которые человек сказал «это свои»
    this.known = new Set(past.map(printOf));
  }

  /** Файл прочитали заново, rows это он весь. Что из него убрали или исправили, забываем, а новое обнюхиваем как обычно. */
  reread(rows) {
    const now = new Set(rows.map(printOf)), stays = row => now.has(printOf(row));
    this.rows = this.rows.filter(stays);
    this.known = new Set([...this.known].filter(print => now.has(print)));
    return this.add(rows);
  }

  /**
   * Пришли новые переводы. Возвращает, на что лаять, самое опасное первым:
   * [{ item: дело, row: новый перевод, trail: след до этого места, next: когда ждать следующий шаг, accounts: счета, какими пёс их знает сейчас }]
   */
  add(rows) {
    const fresh = rows.filter(row => !this.known.has(printOf(row))).map(copy);
    if (!fresh.length) return [];
    const isNew = new Set(fresh.map(row => row.id));
    for (const row of fresh) this.known.add(printOf(row));
    this.rows = [...this.rows, ...fresh].sort((a, b) => a.time - b.time).slice(-MEMORY);

    const { cases, accounts } = analyze(this.rows);
    const waits = cases.filter(item => item.kind === 'chain' && !item.rows.some(row => isNew.has(row.id))).map(item => usualWait(item.rows));
    const spare = waits.length ? waits.reduce((sum, wait) => sum + wait) / waits.length : null;

    return cases
      .filter(item => item.score >= this.threshold && item.rows.some(row => isNew.has(row.id)) && !mayBePayday(item, accounts))
      .map(item => {
        const row = item.rows.filter(({ id }) => isNew.has(id)).at(-1);
        const trail = MOVING.has(item.kind) ? trailTo(row, this.rows) : item.rows;
        return { item, row, trail, next: MOVING.has(item.kind) ? nextStep(trail, spare) : null, accounts };
      })
      .filter(({ item, trail }) => ![...item.rows, ...trail].some(row => this.trusted.has(row.from))); // путь начали свои, значит и дальше идут их деньги
  }

  /** Какую оценку пёс поставил переводу, когда увидел его. */
  scoreOf(id) { return this.rows.find(row => row.id === id)?.risk.score ?? null; }

  trust(ids) { for (const id of ids) this.trusted.add(id); }
  distrust(ids) { for (const id of ids) this.trusted.delete(id); }
}

const MOVING = new Set(['chain', 'amount', 'mixed']); // схемы, где деньги идут дальше и за ними можно успеть

/**
 * Давний счёт днём отправил с сайта крупную сумму, а сравнить её не с чем. Чаще всего так начинается зарплата, поэтому пёс ждёт следующих переводов.
 * В списке дел такой перевод всё равно будет, а если деньги пойдут дальше, пёс залает на цепочку.
 */
function mayBePayday({ kind, rows: [row] }, accounts) {
  const { age, from, to } = CALM.salary;
  const office = row.channel === 'web' && row.age >= age && hour(row.time) >= from && hour(row.time) < to;
  return office && kind === 'amount' && usualAmount(accounts.get(row.from), row) === null;
}

/** Оценки пишутся прямо в перевод, поэтому работаем с копиями: на экранах приложения ничего не поменяется. */
const copy = ({ id, time, from, to, amount, channel, city, age }) => ({ id, time, from, to, amount, channel, city, age });
