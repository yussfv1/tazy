// Граф: путь денег идёт слева направо, счета не налезают друг на друга.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readTransactions } from '../src/core/csv.js';
import { analyze } from '../src/core/analyze.js';
import { accountGraph, caseGraph } from '../src/graph/picture.js';
import { layout } from '../src/graph/layout.js';

const { rows } = readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8'));
const result = analyze(rows);

function checkScene(scene, name) {
  for (const node of scene.nodes) {
    assert.ok(node.x - node.r >= 0 && node.x + node.r <= scene.width, `${name}: ${node.id} вышел за край`);
    assert.ok(node.y - node.r >= 0 && node.y + node.r <= scene.height, `${name}: ${node.id} вышел за верх или низ`);
    for (const other of scene.nodes) {
      if (other.id <= node.id) continue;
      const gap = Math.hypot(node.x - other.x, node.y - other.y) - node.r - other.r;
      assert.ok(gap > 2, `${name}: ${node.id} и ${other.id} налезли друг на друга`);
    }
  }
  for (const link of scene.links) for (const point of link.curve) assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), `${name}: сломанная стрелка`);
}

test('все дела рисуются без наложений, с соседями и без', () => {
  for (const item of result.cases) {
    for (const neighbours of [false, true]) checkScene(layout(caseGraph(result, item, neighbours), 880), `дело ${item.number}, соседи ${neighbours}`);
  }
});

test('любой счёт рисуется на один и на два шага', () => {
  for (const id of result.accounts.keys()) for (const steps of [1, 2]) checkScene(layout(accountGraph(result, id, { steps }), 880), `${id}, шагов ${steps}`);
});

test('цепочка идёт слева направо', () => {
  const chain = result.cases.find(item => item.kind === 'chain'), scene = layout(caseGraph(result, chain), 880);
  const x = id => scene.nodes.find(node => node.id === id).x;
  for (const row of chain.rows) assert.ok(x(row.from) < x(row.to));
});
