// Граф: путь денег идёт слева направо, счета не налезают друг на друга.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readTransactions } from '../src/core/csv.js';
import { analyze } from '../src/core/analyze.js';
import { accountGraph, caseGraph } from '../src/graph/picture.js';
import { layout } from '../src/graph/layout.js';
import { nodeBoxes } from '../src/graph/labels.js';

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
  for (const link of scene.links)
    for (const point of link.curve)
      assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), `${name}: сломанная стрелка`);
}

test('все дела рисуются без наложений, с соседями и без', () => {
  for (const item of result.cases) {
    for (const neighbours of [false, true])
      checkScene(layout(caseGraph(result, item, neighbours), 880), `дело ${item.number}, соседи ${neighbours}`);
  }
});

test('любой счёт рисуется на один и на два шага', () => {
  for (const id of result.accounts.keys())
    for (const steps of [1, 2]) checkScene(layout(accountGraph(result, id, { steps }), 880), `${id}, шагов ${steps}`);
});

test('номер счёта и роль не ложатся на соседние кружки', () => {
  const inside = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2
    && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
  const scenes = [
    ...result.cases.map(item => [`дело ${item.number}`, caseGraph(result, item)]),
    ...[...result.accounts.keys()].map(id => [id, accountGraph(result, id)])
  ];
  for (const [name, picture] of scenes) {
    const boxes = layout(picture, 880).nodes.map(node => ({
      id: node.id, circle: nodeBoxes(node)[0], words: nodeBoxes(node).slice(1),
    }));
    for (const { id, words } of boxes)
      for (const other of boxes)
        if (other.id !== id)
          for (const box of words)
            assert.ok(!inside(box, other.circle), `${name}: подпись ${id} на кружке ${other.id}`);
  }
});

test('много соседей: граф всё равно помещается на экран, а суммы стоят у номеров счетов', () => {
  const [busy] = [...result.accounts.values()].sort((a, b) => b.risk.score - a.risk.score);
  const picture = accountGraph(result, busy.id);
  assert.ok(picture.nodes.length > 12, 'нужен счёт, у которого много соседей');
  for (const [width, most] of [[960, 450], [770, 360], [358, 420]]) {
    const { height, width: total, nodes, links } = layout(picture, width, { least: 300, most });
    assert.ok(height <= 560, `при ширине ${width} высота ${height}`);
    assert.ok(total <= width * 1.25, `при ширине ${width} граф шириной ${total}`);
    for (const node of nodes.filter(({ aside, place }) => aside && place === 'main')) {
      const { label } = links.find(({ from, to, hot }) => hot.length && (from === node.id || to === node.id));
      assert.ok(
        label.beside && Math.abs(label.y - node.y) < 20 && label.left >= 0 && label.right <= total,
        `${node.id}: сумма не рядом`);
    }
  }
});

test('цепочка идёт слева направо', () => {
  const chain = result.cases.find(item => item.kind === 'chain'), scene = layout(caseGraph(result, chain), 880);
  const x = id => scene.nodes.find(node => node.id === id).x;
  for (const row of chain.rows) assert.ok(x(row.from) < x(row.to));
});
