// Мостик между ночным сторожем и приложением: сторож отдаёт ему свою таблицу, а приложение говорит, что ответил пёс.
// Всё остаётся внутри компьютера: снаружи этот адрес не виден, а без ключа, который знают только сторож и открытое им окно, он молчит.
import { randomBytes } from 'node:crypto';
import { transfersCsv } from '../../src/core/results.js';
import { startServer } from '../serve.mjs';

const MOST = 20_000; // длиннее слов у пса не бывает

/** table() возвращает { name, rows, version }, onSay(слова) получает то, что пёс ответил в приложении. */
export async function startBridge({ table, onSay, port }) {
  const key = randomBytes(18).toString('base64url'), windows = new Set(); // открытые окна приложения
  const answers = {
    table(request, response, seen) {
      const { name, rows, version } = table(), same = seen === String(version);
      response.writeHead(same ? 204 : 200, {
        'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'X-Version': String(version), 'X-Name': encodeURIComponent(name),
      });
      response.end(same ? undefined : transfersCsv(rows));
    },
    news(request, response) {
      response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      response.write(': привет\n\n');
      windows.add(response);
      request.on('close', () => windows.delete(response));
    },
    async say(request, response) {
      let text = '';
      for await (const part of request) { text += part; if (text.length > MOST) return request.destroy(); }
      response.writeHead(204).end();
      try { onSay(JSON.parse(text)); } catch { /* не разобрали, значит это не наше приложение */ }
    },
  };
  const { address, server } = await startServer({
    port,
    route(request, response, path) {
      const [, post, secret, what] = path.split('/');
      if (post !== 'post') return false;
      if (secret !== key || !Object.hasOwn(answers, what)) throw new Error('чужой ключ');
      answers[what](request, response, new URL(request.url, address).searchParams.get('v'));
      return true;
    },
  });
  return {
    address,
    get open() { return windows.size > 0; },
    /** Сказать открытому приложению, что делать: { do: 'show', row } показать путь, { do: 'listen' } послушать, { do: 'chat' } открыть чат. */
    tell: news => { for (const window of windows) window.write(`data: ${JSON.stringify(news)}\n\n`); },
    /** Адрес нового окна. Ключ стоит после #, поэтому ни в какие журналы он не попадает. */
    addressFor: ({ do: what, row = '' }) => `${address}/#post=${key}&${what}=${encodeURIComponent(row)}`,
    close: () => { for (const window of windows) window.end(); server.close(); server.closeAllConnections(); },
  };
}
