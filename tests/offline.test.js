// Приложение открывается без интернета, только если в sw.js записаны все его файлы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { appFiles, savedFiles } from '../tools/offline.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('в sw.js записаны все файлы приложения', () => {
  assert.deepEqual(savedFiles().sort(), appFiles().sort(), 'Список устарел. Запустите: npm run offline');
});

test('в манифесте все пути относительные, а картинки существуют', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  for (const path of [manifest.start_url, manifest.scope, manifest.file_handlers[0].action]) assert.equal(path, './');
  for (const { src } of [...manifest.icons, ...(manifest.screenshots ?? [])]) assert.ok(!src.startsWith('/') && existsSync(new URL(`../${src}`, import.meta.url)), src);
});

test('приложение не обращается к чужим сайтам', () => {
  const rule = read('index.html').match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(rule, /default-src 'none'/);
  assert.match(rule, /connect-src 'self'/);
  assert.doesNotMatch(rule, /https?:|\*/);
  for (const path of appFiles().filter(file => /\.(js|css|html)$/.test(file))) {
    const links = [...read(path).matchAll(/https?:\/\/[^\s'"`<)]+/g)].map(([link]) => link).filter(link => !/^http:\/\/(www\.w3\.org|localhost)/.test(link));
    assert.deepEqual(links, [], path);
  }
});
