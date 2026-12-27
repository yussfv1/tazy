// Собирает список файлов приложения для sw.js, чтобы оно открывалось без интернета.
// Запуск: npm run offline (после того, как добавили или удалили файл)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url), WORKER = new URL('sw.js', ROOT);
const LIST = /const FILES = \[[^\]]*\];/;

export const appFiles = () => [
  'index.html', 'manifest.webmanifest', 'data/transactions.csv', 'data/crypto.csv',
  ...['icons', 'styles', 'src'].flatMap(folder => readdirSync(new URL(folder, ROOT), { recursive: true, withFileTypes: true })
    .filter(item => item.isFile() && /\.(js|css|svg|png)$/.test(item.name))
    .map(item => `${item.parentPath}/${item.name}`.replaceAll('\\', '/').replace(/^.*\/(icons|styles|src)\b/, '$1'))
    .sort()),
];

export const savedFiles = () => [...readFileSync(WORKER, 'utf8').match(LIST)[0].matchAll(/'([^']+)'/g)].map(([, path]) => path);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = appFiles();
  writeFileSync(WORKER, readFileSync(WORKER, 'utf8').replace(LIST, `const FILES = [\n${files.map(path => `  '${path}',`).join('\n')}\n];`));
  console.log(`В списке ${files.length} файлов`);
}
