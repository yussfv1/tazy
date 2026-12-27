// Приложение открывается двойным щелчком, без установки и без интернета. Здесь следим, чтобы сборка не отстала
// от исходников.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext, Script } from 'node:vm';
import { build, print } from '../tools/build.mjs';
import { commandFor } from '../tools/window.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const ruleOf = page => page.match(/Content-Security-Policy" content="([^"]+)"/)[1];
const app = read('tazy.html');

test('tazy.html собран из нынешних исходников', () => {
  assert.ok(app === build(), 'Сборка отстала. Запустите: npm run build');
});

test('скрипты в сборке целые, и браузер выполнит только наш', () => {
  const [, code] = app.match(/<script>([\s\S]*?)<\/script>/);
  const [, eyes] = app.match(/<script type="text\/plain" id="src\/eyes\/worker\.js">([\s\S]*?)<\/script>/);
  for (const script of [code, eyes]) assert.doesNotThrow(() => new Script(script));
  assert.ok(ruleOf(app).includes(`script-src ${print(code)};`));
  const source = read('index.html'), [, jump] = source.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(ruleOf(source).includes(print(jump)), `в index.html поменяли скрипт, его новый отпечаток ${print(jump)}`);
});

test('сборке не нужен ни один файл рядом', () => {
  const links = [...app.matchAll(/<(?:link|script|img)\b[^>]*\b(?:src|href)="([^"]+)"/g)]
    .map(([, link]) => link)
    .filter(link => !link.startsWith('data:'));
  assert.deepEqual(links, []);
  for (const path of ['data/transactions.csv', 'data/crypto.csv'])
    assert.ok(app.includes(`id="${path}">${read(path)}</script>`), path);
});

test('голос пса лежит в сборке целиком', () => {
  const [, sound] = app.match(/<script type="text\/plain" id="data\/voice\.mp3">([\s\S]*?)<\/script>/);
  assert.ok(Buffer.from(sound, 'base64').equals(readFileSync(new URL('../data/voice.mp3', import.meta.url))));
  assert.ok(app.includes(`id="data/voice.json">${read('data/voice.json')}</script>`));
});

test('таблица с переводами не может уйти в интернет', () => {
  for (const page of [app, read('index.html')]) {
    assert.match(ruleOf(page), /default-src 'none'/);
    assert.match(ruleOf(page), /form-action 'none'/);
    assert.doesNotMatch(ruleOf(page), /https?:|\*/);
  }
  assert.match(ruleOf(app), /connect-src 'none'/);
  assert.match(ruleOf(read('index.html')), /connect-src 'self'/);
  const strangers = [...app.matchAll(/https?:\/\/[^\s'"`<)]+/g)]
    .map(([link]) => link)
    .filter(link => !/^http:\/\/(www\.w3\.org|localhost)/.test(link));
  assert.deepEqual(strangers, []);
});

test('установленное приложение открывает сборку, и все его картинки на месте', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  for (const path of [manifest.start_url, manifest.file_handlers[0].action]) assert.equal(path, './tazy.html');
  for (const { src } of manifest.icons)
    assert.ok(!src.startsWith('/') && existsSync(new URL(`../${src}`, import.meta.url)), src);
});

test('главный адрес сайта и без интернета ведёт на сборку, а у npm start показывает исходники', () => {
  const answerTo = (page, asked) => {
    const heard = {};
    const self = { location: new URL('sw.js', page), addEventListener: (name, what) => { heard[name] = what; } };
    runInNewContext(read('sw.js'), { self, URL, Response, caches: null, fetch: null });
    let answer = null;
    heard.fetch({
      request: { method: 'GET', url: new URL(asked, page).href }, respondWith: given => { answer = given; },
    });
    return answer?.headers?.get('location') ?? null;
  };
  const site = 'https://example.com/tazy/';
  for (const asked of ['./', './?from=link', 'index.html']) assert.equal(answerTo(site, asked), `${site}tazy.html`);
  for (const asked of ['docs/tazy.pdf', 'results.csv']) assert.equal(answerTo(site, asked), null);
  assert.equal(answerTo('http://127.0.0.1:8000/', './'), null);
});

test('npm start открывает отдельное окно, а если Chrome и Edge нет, обычную вкладку', () => {
  const address = 'http://localhost:8000', edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const windows = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)' };
  assert.deepEqual(commandFor(address, 'win32', windows, path => path === edge).slice(0, 2), [
    edge, `--app=${address}`,
  ]);
  assert.deepEqual(commandFor(address, 'win32', windows, () => false), ['cmd', '/c', 'start', '', address]);
  assert.deepEqual(commandFor(address, 'darwin', { HOME: '/Users/a' }, () => false), ['open', address]);
  assert.deepEqual(commandFor(address, 'linux', {}, () => false), ['xdg-open', address]);
});
