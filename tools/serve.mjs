// Маленький сервер для тех, кто правит код или хочет установить приложение себе. Им же пользуется ночной сторож.
// Запуск: npm start. Окно приложения откроется само.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openWindow } from './window.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const HOME = '127.0.0.1'; // не localhost: под этим именем может отвечать другая программа
const PRIVATE = ['guard.json']; // настройки сторожа: в них адрес почты
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg',
};

/**
 * Запускает сервер и возвращает { address, server }. Слышат его только программы на этом же компьютере.
 * route(request, response, path) отвечает на свои адреса и возвращает true, остальное сервер берёт из папки проекта.
 */
export function startServer({ port = Number(process.env.PORT ?? 8000), route = () => false } = {}) {
  const server = createServer(async (request, response) => {
    try {
      if (![`${HOME}:${port}`, `localhost:${port}`].includes(request.headers.host))
        throw new Error('чужой сайт притворился нашим адресом');
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (route(request, response, path)) return;
      const file = join(ROOT, path.endsWith('/') ? `${path}index.html` : path), inside = file.slice(ROOT.length);
      const hidden = `${sep}${inside}`.includes(`${sep}.`) || PRIVATE.includes(inside.toLowerCase());
      if (!file.startsWith(ROOT) || hidden) throw new Error('чужой путь');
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
  return new Promise((ready, wrong) => {
    server.on('error', error => {
      if (error.code !== 'EADDRINUSE') return wrong(error);
      port++; // порт занят, пробуем следующий
      server.listen(port, HOME);
    });
    server.on('listening', () => {
      ({ port } = server.address());
      ready({ address: `http://${HOME}:${port}`, server });
    });
    server.listen(port, HOME);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { address } = await startServer();
  console.log(`Тазы ждёт здесь: ${address}\nОстановить: Ctrl+C`);
  if (process.argv.includes('--open')) openWindow(address);
}
