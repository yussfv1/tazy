// Маленький сервер для тех, кто правит код или хочет установить приложение себе.
// Запуск: npm start. Окно приложения откроется само.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openWindow } from './window.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};

let port = Number(process.env.PORT ?? 8000);

const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = join(ROOT, path.endsWith('/') ? `${path}index.html` : path);
    if (!file.startsWith(ROOT) || file.slice(ROOT.length - 1).includes(`${sep}.`)) throw new Error('чужой путь');
    const body = await readFile(file);
    response.writeHead(200, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(body);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Такой страницы нет');
  }
});

server.on('error', error => {
  if (error.code !== 'EADDRINUSE') throw error;
  port++; // порт занят, пробуем следующий
  server.listen(port, '127.0.0.1');
});
server.on('listening', () => {
  const address = `http://127.0.0.1:${port}`; // не localhost: под этим именем может отвечать другая программа
  console.log(`Тазы ждёт здесь: ${address}\nОстановить: Ctrl+C`);
  if (process.argv.includes('--open')) openWindow(address);
});
server.listen(port, '127.0.0.1');
