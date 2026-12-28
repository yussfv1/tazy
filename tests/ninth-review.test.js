// Девятый разбор: подпись у счёта говорит о его переводе, а пострадавший не выглядит подозреваемым.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/core/analyze.js';
import { readTransactions } from '../src/core/csv.js';
import { VICTIM_LIMIT } from '../src/core/nose.js';
import { layout } from '../src/graph/layout.js';
import { accountGraph } from '../src/graph/picture.js';
import { pay, study, usualLife } from './help.js';

const result = analyze(
  readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8')).rows);
const { accounts } = result;

/** Счёт, у номера которого стоит эта подпись. */
const captioned = ({ nodes }, { from, to, label }) =>
  nodes.find(node => [from, to].includes(node.id) && node.aside === label.beside && Math.abs(node.y + 13 - label.y) < 1);

test('сумма у номера счёта это его перевод с тем, чью страницу открыли', () => {
  let seen = 0;
  for (const id of accounts.keys()) for (const steps of [1, 2]) for (const [width, most] of [[960, 450], [770, 360], [358, 420]]) {
    const scene = layout(accountGraph(result, id, { steps }), width, { least: 300, most });
    for (const link of scene.links.filter(({ label }) => label?.beside)) {
      const node = captioned(scene, link);
      assert.ok([link.from, link.to].includes(node.parent), `${id}: у ${node.id} подписан перевод ${link.from} → ${link.to}`);
      seen++;
    }
  }
  assert.ok(seen > 100, 'подписи сбоку вообще есть');
});

test('ACC0206 заплатил сборщику 23 000 ₸, и у сборщика стоит эта сумма, а не чужие 14 500', () => {
  const { links } = layout(accountGraph(result, 'ACC0206'), 770, { least: 300, most: 360 });
  const beside = links.filter(({ label, from, to }) => label?.beside && [from, to].includes('ACC0126'));
  assert.deepEqual(beside.map(({ from }) => from), ['ACC0206']);
});

const card = (time, city, amount) => pay(`2026-11-20 ${time}`, 'A', 'кафе', amount, { channel: 'card', city });
const stolen = [...usualLife('A'), card('12:00', 'Актобе', 4000), card('12:20', 'Алматы', 30_000)];
const pool = ['A', 'Б', 'В', 'Г', 'Д', 'Е'].map((id, i) => pay(`2026-11-10 1${i}:00`, id, 'СБОРЩИК', 30_000 + i * 1000));
const drain = pay('2026-11-10 18:00', 'СБОРЩИК', 'X', 180_000);

test('хозяин украденной карты сам пострадал: риск не выше среднего, даже если его обманули дважды', () => {
  for (const rows of [stolen, [...stolen, ...pool, drain]]) {
    const { risk, victim } = study(rows).accounts.get('A');
    assert.ok(victim && risk.score <= VICTIM_LIMIT, `риск ${risk.score}`);
  }
  for (const id of ['ACC0058', 'ACC0069', 'ACC0206', 'ACC0026']) {
    const { risk, victim } = accounts.get(id);
    assert.ok(victim && risk.score <= VICTIM_LIMIT, `${id}: риск ${risk.score}`);
  }
});

test('кого обманули, тот от этого не подозрительнее: чужая вина к своей не прибавляется', () => {
  const night = [0, 4, 8, 12].map((min, i) => pay(`2026-11-20 03:${10 + min}`, 'A', `новый ${i}`, 60_000));
  const alone = study([...usualLife('A'), ...night]).accounts.get('A').risk.score;
  const { risk, notes } = study([...usualLife('A'), ...night, ...pool, drain]).accounts.get('A');
  assert.deepEqual(notes.map(({ role }) => role), ['burst', 'payer']);
  assert.equal(risk.score, alone);
  assert.equal(risk.reasons.length, 2, 'но про обман на экране сказано');
});

test('одну и ту же украденную карту пёс по-прежнему связывает в группу', () => {
  const again = [['12:00', 'Актобе', 4000], ['12:20', 'Шымкент', 31_000]]
    .map(([time, city, amount]) => pay(`2026-11-26 ${time}`, 'A', 'кафе', amount, { channel: 'card', city }));
  const { groups, kinds } = study([...stolen, ...again]);
  assert.deepEqual(kinds, ['teleport', 'teleport']);
  assert.equal(groups.length, 1);
});
