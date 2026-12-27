// Граф: путь денег идёт слева направо, счета не налезают друг на друга.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readTransactions } from '../src/core/csv.js';
import { analyze } from '../src/core/analyze.js';
import { accountGraph, caseGraph } from '../src/graph/picture.js';
import { layout } from '../src/graph/layout.js';
import { nodeBoxes } from '../src/graph/labels.js';
import { pointAt } from '../src/graph/curve.js';
import { pay, study } from './help.js';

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

test('когда стрелок много, подписи не ложатся друг на друга', () => {
  const payers = ['А', 'Б', 'В', 'Г', 'Д', 'Е'], shops = ['1', '2', '3', '4', '5'];
  const rows = payers.flatMap((from, i) => shops.map((to, j) =>
    pay(`2026-11-10 07:${10 + i * 6 + j}`, from, `получатель ${to}`, 150_000 + i * 9000 + j * 21_000)));
  const own = study(rows), { links } = layout(caseGraph(own, own.cases[0]), 770);
  const labels = links.map(link => link.label).filter(Boolean);
  const area = box => (box.right - box.left) * (box.bottom - box.top);
  assert.ok(labels.length >= 10 && labels.length < links.length, 'часть подписей убрана');
  for (const [i, a] of labels.entries()) for (const b of labels.slice(i + 1)) {
    const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const high = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    assert.ok(
      wide <= 0 || high <= 0 || wide * high <= Math.max(area(a), area(b)) * 0.1,
      `${a.lines[0]} и ${b.lines[0]}`);
  }
});

test('кому платили проценты, те стоят рядом с остальными вкладчиками, а деньги к ним идут встречной стрелкой', () => {
  const rows = ['Асан', 'Дина', 'Ерлан', 'Жанна'].flatMap((id, i) => [
    pay(`2026-11-02 1${i}:00`, id, 'Фонд', 100_000 + i * 10_000),
    pay(`2026-11-08 1${i}:00`, 'Фонд', id, 20_000 + i * 2000),
    pay(`2026-11-14 1${i}:00`, 'Фонд', id, 20_000 + i * 2000),
    pay(`2026-11-16 1${i}:00`, id, 'Фонд', 300_000 + i * 30_000),
  ]);
  const own = study(rows), { nodes, links } = layout(caseGraph(own, own.cases[0]), 770);
  assert.equal(own.cases[0].kind, 'pyramid');
  assert.equal(new Set(nodes.map(node => node.x)).size, 2, 'два столбца: люди и счёт');
  const back = links.find(({ from, to }) => from === 'Фонд' && to === 'Ерлан');
  const there = links.find(({ from, to }) => from === 'Ерлан' && to === 'Фонд');
  assert.ok(pointAt(back.curve, 0.5).y > pointAt(there.curve, 0.5).y, 'встречная идёт чуть ниже');
});

test('соседи с длинными номерами не заезжают друг на друга и за край', () => {
  const id = n => `KZ${10432144 + n * 7919}`, rows = [], steps = [90, 91, 92, 93].map(id);
  steps.forEach((step, i) => {
    for (let day = 1; day <= 4; day++) {
      rows.push(pay(`2026-11-0${day} 1${i}:00`, id(i * 10 + day), step, 9000 + day));
      rows.push(pay(`2026-11-0${day} 1${i}:30`, step, id(i * 10 + 5 + day), 3000 + day));
    }
  });
  steps.slice(1).forEach((to, i) => rows.push(pay(`2026-11-20 21:0${i * 3}`, steps[i], to, 774_000 - i * 9000)));
  const own = study(rows);
  for (const width of [345, 770, 1200]) {
    const { nodes, width: total } = layout(caseGraph(own, own.cases[0], true), width);
    const boxes = nodes.flatMap(node => nodeBoxes(node).map(box => ({ ...box, id: node.id })));
    for (const a of boxes) {
      assert.ok(a.left >= -1 && a.right <= total + 1, `${a.id} за краем при ширине ${width}`);
      for (const b of boxes) {
        if (a.id >= b.id) continue;
        const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const high = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        assert.ok(wide <= 0 || high <= 0, `${a.id} и ${b.id} при ширине ${width}`);
      }
    }
  }
});

test('номера шагов идут с пропуском: последний столбец всё равно на рисунке', () => {
  const link = (from, to) => ({ key: `${from}${to}`, from, to, rows: [], hot: [] });
  const node = (id, layer) => ({ id, layer, place: 'main', role: '' });
  const picture = {
    shape: 'columns', nodes: [node('А', 0), node('Б', 1), node('В', 4)], links: [link('А', 'Б'), link('Б', 'В')],
  };
  const { nodes, width } = layout(picture, 770);
  assert.ok(nodes.every(({ x, r }) => x - r > 0 && x + r < width));
});

test('кольцо на телефоне: номера не встречаются посередине, а суммы не вылезают за рисунок', () => {
  for (const count of [3, 4, 5, 6]) {
    const ids = Array.from({ length: count }, (_, i) => `A${307745 + i * 5311}`);
    const rows = ids.map((from, i) => pay(`2026-11-10 1${i}:00`, from, ids[(i + 1) % count], 498_000 - i * 4000));
    const own = study(rows);
    assert.equal(own.cases[0].kind, 'ring');
    for (const width of [345, 770]) {
      const { nodes, links, height } = layout(caseGraph(own, own.cases[0]), width, { least: 300, most: 300 });
      const ids = nodes.map(node => nodeBoxes(node)[1]);
      for (const [i, a] of ids.entries()) for (const b of ids.slice(i + 1)) {
        const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const high = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        assert.ok(wide <= 0 || high <= 14, // у рамки запас по высоте: на соседних строках номера не касаются
           `${count} счетов, ширина ${width}`);
      }
      assert.ok(
        links.every(({ label }) => label.top >= 0 && label.bottom <= height),
        `${count} счетов, ширина ${width}`);
    }
  }
});
