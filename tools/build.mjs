// Собирает всё приложение в один файл tazy.html. Его открывают двойным щелчком: ни установки, ни сервера, ни интернета.
// Запуск: npm run build, после любой правки в index.html, src, styles, data или icons/icon.svg. Тест следит, чтобы
// сборка не отставала.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const IMPORT = /^import (?:(\w+)|\{([\s\S]*?)\}) from '([^']+)';$/gm;
const EXPORT = /^export (?:(default) |((?:async )?function|const|class) (\w+))/gm;
const DATA = ['data/transactions.csv', 'data/crypto.csv'], WORKER = 'src/eyes/worker.js';
const VOICE = { index: 'data/voice.json', sound: 'data/voice.mp3' }; // голос пса

const read = path => readFileSync(new URL(path, ROOT), 'utf8').replaceAll('\r\n', '\n');
const nameOf = path => path.replace(/\W/g, '_');
const beside = (path, link) => posix.join(posix.dirname(path), link);

/** Все модули, без которых не работает этот: сначала те, от которых зависят остальные. */
function modules(entry) {
  const list = new Map();
  const visit = (path, trail) => {
    if (trail.includes(path)) throw new Error(`Файлы импортируют друг друга по кругу: ${[...trail, path].join(' → ')}`);
    if (list.has(path)) return;
    const code = read(path);
    for (const [, , , link] of code.matchAll(IMPORT)) visit(beside(path, link), [...trail, path]);
    list.set(path, code);
  };
  visit(entry, []);
  return list;
}

/** Каждый файл попадает в свою функцию, поэтому одинаковые имена в разных файлах друг другу не мешают. */
export function bundle(entry) {
  const list = modules(entry), given = new Map();
  const parts = [...list].map(([path, code]) => {
    const names = [];
    const body = code.replace(IMPORT, (_, whole, some, link) => {
      const from = beside(path, link);
      const wanted = whole
        ? [['standard', whole]]
        : some.split(',').filter(name => name.trim()).map(name => name.trim().split(' as '));
      for (const [name] of wanted)
        if (!given.get(from).includes(name)) throw new Error(`${path} просит ${name}, а в ${from} его нет`);
      return `const { ${wanted.map(([name, own]) => (own ? `${name}: ${own}` : name)).join(', ')} } = ${nameOf(from)};`;
    }).replace(EXPORT, (_, standard, kind, name) => {
      names.push(standard ? 'standard' : name);
      return standard ? 'const standard = ' : `${kind} ${name}`;
    }).replaceAll('import.meta.url', 'document.baseURI');
    const forgotten = body.match(/^(?:import|export)\b.*/m);
    if (forgotten) throw new Error(`${path}: сборщик не понял строку «${forgotten[0]}»`);
    given.set(path, names);
    return `// ${path}\nconst ${nameOf(path)} = (() => {\n${body.trim()}\nreturn { ${names.join(', ')} };\n})();\n`;
  });
  return `'use strict';\n\n${parts.join('\n')}`;
}

/** Отпечаток скрипта: браузер выполнит только его и ничего больше. */
export const print = code => `'sha256-${createHash('sha256').update(code, 'utf8').digest('base64')}'`;

/** Любая вставка внутрь <script> должна дойти до браузера буква в букву. */
function script(text, marks = '') {
  if (/<\/script|<!--/i.test(text))
    throw new Error('Внутри скрипта есть </script или <!--, браузер оборвёт его раньше времени');
  return `<script${marks}>${text}</script>`;
}

export function build() {
  const code = `\n${bundle('src/main.js')}`;
  const rule = `default-src 'none'; script-src ${print(code)}; style-src 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'none'; `
    + `worker-src 'self' blob:; manifest-src 'self'; base-uri 'none'; form-action 'none'`;
  const inside = [
    ...DATA.map(path => script(read(path), ` type="text/csv" id="${path}"`)),
    script(`\n${bundle(WORKER)}`, ` type="text/plain" id="${WORKER}"`),
    script(code),
    // голос самый тяжёлый, поэтому он последний: приложение уже работает, пока браузер дочитывает страницу
    script(read(VOICE.index), ` type="application/json" id="${VOICE.index}"`),
    script(readFileSync(new URL(VOICE.sound, ROOT), 'base64'), ` type="text/plain" id="${VOICE.sound}"`),
  ];
  return read('index.html')
    .replace('<!doctype html>\n',
      '<!doctype html>\n<!-- Собрано командой npm run build, руками не править. Исходники: index.html, src и styles. -->\n')
    .replace(/ *<!-- Только для исходников[\s\S]*?<!-- конец -->\n/g, '')
    .replace(/(Content-Security-Policy" content=")[^"]*/, (_, start) => start + rule)
    .replace(/href="icons\/icon\.svg"/,
      () => `href="data:image/svg+xml,${encodeURIComponent(read('icons/icon.svg').trim())}"`)
    .replace(/<link rel="stylesheet" href="([^"]+)">/g,
      (_, path) => `<style data-file="${path}">\n${read(path)}</style>`)
    .replace('</body>', () => `${inside.join('\n')}\n</body>`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = build();
  writeFileSync(new URL('tazy.html', ROOT), page);
  console.log(`tazy.html: ${Math.round(Buffer.byteLength(page) / 1024)} КБ`);
}
