// Мостик сторожа: таблицу видит только окно, которое он открыл сам, а пёс на столе не показывает спрятанного.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import test from 'node:test';
import { readTransactions } from '../src/core/csv.js';
import { Duty } from '../src/dog/duty.js';
import { startBridge } from '../tools/guard/bridge.mjs';
import { art, barkOf, lineOf, sayOf } from '../tools/guard/desk.mjs';

const { rows } = readTransactions(readFileSync(new URL('../data/transactions.csv', import.meta.url), 'utf8'));
const strip = row => ({
  id: row.id, time: row.time, from: row.from, to: row.to, amount: row.amount, channel: row.channel, city: row.city, age: row.age,
});

/** Мостик на свободном порту. heard: что услышал сторож. */
async function build() {
  const heard = [], state = { name: 'Выписки, ноябрь', rows, version: 7 };
  const bridge = await startBridge({ port: 0, table: () => state, onSay: news => heard.push(news) });
  const [, key] = bridge.addressFor({ do: 'chat' }).match(/#post=([\w-]{24})&chat=$/);
  return { bridge, heard, state, at: path => `${bridge.address}/post/${key}/${path}` };
}

test('таблица доходит до приложения целиком, а без новостей второй раз не едет', async () => {
  const { bridge, at } = await build();
  try {
    const answer = await fetch(at('table'));
    assert.deepEqual(readTransactions(await answer.text()).rows.map(strip), rows.map(strip));
    assert.equal(decodeURIComponent(answer.headers.get('X-Name')), 'Выписки, ноябрь');
    assert.equal((await fetch(`${at('table')}?v=7`)).status, 204);
    assert.equal((await fetch(`${at('table')}?v=6`)).status, 200);
  } finally { bridge.close(); }
});

test('без ключа, с чужого сайта и к настройкам сторожа хода нет', async () => {
  const { bridge, at, heard } = await build();
  try {
    const wrong = `/post/${'A'.repeat(24)}/table`;
    for (const path of ['/post/', '/post/table', wrong, '/guard.json', '/GUARD.JSON', '/tools/../guard.json', '/.git/config']) {
      assert.equal((await fetch(bridge.address + path)).status, 404, path);
    }
    const { status, headers } = await new Promise(ready => { // чужой сайт, который прикинулся нашим адресом
      const { hostname, port, pathname } = new URL(at('table'));
      request(
        { hostname, port, path: pathname, headers: { host: `evil.example:${port}` } },
        answer => { answer.resume(); ready({ status: answer.statusCode, headers: answer.headers }); }
      ).end();
    });
    assert.equal(status, 404);
    assert.equal(headers['access-control-allow-origin'], undefined);
    await fetch(at('say'), { method: 'POST', body: 'не наше' });
    assert.deepEqual(heard, [], 'непонятное пропускаем и не падаем');
  } finally { bridge.close(); }
});

test('сторож просит открытое приложение показать путь, а оно передаёт слова пса', async () => {
  const { bridge, heard, at } = await build();
  try {
    assert.equal(bridge.open, false);
    const reader = (await fetch(at('news'))).body.getReader(), words = [];
    words.push(new TextDecoder().decode((await reader.read()).value));
    assert.equal(bridge.open, true);
    bridge.tell({ do: 'show', row: 'T000744' });
    words.push(new TextDecoder().decode((await reader.read()).value));
    assert.equal(words.at(-1), 'data: {"do":"show","row":"T000744"}\n\n');
    await fetch(at('say'), { method: 'POST', body: JSON.stringify({ title: 'Слушаю вас' }) });
    assert.deepEqual(heard, [{ title: 'Слушаю вас' }]);
    await reader.cancel();
  } finally { bridge.close(); }
});

test('облачко на столе прячет суммы и номера, если человек так решил', () => {
  const duty = new Duty(), alarms = rows.flatMap(row => duty.add([row]));
  for (const alarm of alarms) {
    const { title, text, aloud } = barkOf(alarm, { hide: true });
    assert.doesNotMatch(`${title} ${text} ${aloud}`, /ACC\d|₸|undefined/);
    assert.ok(barkOf(alarm).title.length < 120);
  }
  assert.match(barkOf(alarms.find(({ row }) => row.id === 'T000743')).title, /ACC0158 отправил/);
});

test('слова для пса на столе короткие и доходят до Windows любыми буквами', () => {
  const { title, text, ms } = sayOf({ title: 'я'.repeat(900), text: 'ә'.repeat(900), ms: 1e9 });
  assert.ok(title.length <= 220 && text.length <= 160 && ms <= 60_000);
  const line = lineOf({ title: 'Гав, ₸ и «қ»', ...art() });
  assert.match(line, /^[\x20-\x7e]+\n$/);
  assert.equal(JSON.parse(line).title, 'Гав, ₸ и «қ»');
});

test('файл пса для Windows сохранён с меткой, иначе русские буквы сломаются', () => {
  assert.deepEqual([...readFileSync(new URL('../tools/guard/dog.ps1', import.meta.url)).subarray(0, 3)], [0xef, 0xbb, 0xbf]);
});
