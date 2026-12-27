// Собирает описание docs/tazy.pdf из текста docs/pdf.md. Запуск: npm run pdf
// Печатает браузер, который уже есть на компьютере: Edge или Chrome.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MAX_PAGES = 5; // больше по условию нельзя
const path = name => fileURLToPath(new URL(`../${name}`, import.meta.url));
const BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge',
];

function build() {
  const text = readFileSync(path('docs/pdf.md'), 'utf8'), page = path('docs/pdf.html'), result = path('docs/tazy.pdf');
  const browser = BROWSERS.find(existsSync), profile = mkdtempSync(join(tmpdir(), 'tazy-pdf-'));
  writeFileSync(page, pageOf(text));
  if (!browser) return console.log(`Не нашёл Edge или Chrome. Откройте ${page} и сохраните её как PDF.`);

  execFileSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run',
    '--disable-extensions',
    '--no-pdf-header-footer',
    `--user-data-dir=${profile}`, `--print-to-pdf=${result}`, pathToFileURL(page).href], { stdio: 'ignore' });
  rmSync(page);
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

  const pages = readFileSync(result, 'latin1').match(/\/Type\s*\/Page\b/g).length;
  const empty = text.match(/\*вписать[^*]*\*/g) ?? [];
  console.log(`docs/tazy.pdf готов, страниц ${pages}`);
  if (pages > MAX_PAGES) {
    console.log(`Можно не больше ${MAX_PAGES}: сократите текст в docs/pdf.md`);
    process.exitCode = 1; // чтобы это не проскочило незамеченным
  }
  if (empty.length) console.log(`Ещё не вписано: ${empty.join(', ')}`);
}

const pageOf = text => `<!DOCTYPE html>
<html lang="ru"><meta charset="utf-8"><title>Тазы: описание</title>
<link rel="stylesheet" href="../styles/base.css"><link rel="stylesheet" href="pdf.css">
${text.replace(/<!--[\s\S]*?-->/g, '').trim().split(/^(?=# )/m).map(part => `<section>${html(part)}</section>`).join('\n')}
</html>`;

/** Самая нужная часть Markdown: заголовки, абзацы, списки, таблицы, картинки и команды. */
export function html(text) {
  return text.trim().split(/\n{2,}/).map(block => {
    const lines = block.split('\n');
    const [first] = lines;
    const title = /^(#+) (.+)$/.exec(first);
    const picture = /^!\[(.*)\]\((.+)\)$/.exec(first);
    if (title) return `<h${title[1].length}>${inline(title[2])}</h${title[1].length}>`;
    if (picture)
      return `<figure class="${/(\w+)\.\w+$/.exec(picture[2])[1]}"><img src="${picture[2]}" `
        + `alt=""><figcaption>${inline(picture[1])}</figcaption></figure>`;
    if (first.startsWith('```')) return `<pre><code>${escape(lines.slice(1, -1).join('\n'))}</code></pre>`;
    if (first.startsWith('| ') || first.startsWith('|')) return tableOf(lines);
    if (first.startsWith('- ')) return `<ul>${lines.map(line => `<li>${inline(line.slice(2))}</li>`).join('')}</ul>`;
    if (/^\d+\. /.test(first))
      return `<ol>${lines.map(line => `<li>${inline(line.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`;
    return `<p>${inline(lines.join(' '))}</p>`;
  }).join('\n');
}

function tableOf([head, , ...rows]) {
  const cells = line => line.slice(1, -1).split('|').map(cell => cell.trim()), body = rows.map(cells);
  // числа ставим по правому краю
  const number = cells(head).map((_, i) => body.every(row => /^[\d\s,.]+₸?$/.test(row[i])));
  const line = (tag, list) =>
    `<tr>${list.map((cell, i) => `<${tag}${number[i] ? ' class="number"' : ''}>${inline(cell)}</${tag}>`).join('')}</tr>`;
  // название и числа: такой таблице вся ширина не нужна
  const narrow = number.filter(Boolean).length === number.length - 1;
  const top = line('th', cells(head)), rest = body.map(row => line('td', row)).join('');
  return `<table${narrow ? ' class="narrow"' : ''}><thead>${top}</thead><tbody>${rest}</tbody></table>`;
}

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const inline = text => escape(text)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\*(.+?)\*/g, '<em>$1</em>')
  .replace(/https?:\/\/[^\s,]+?(?=[.,]?(\s|$))/g, '<a href="$&">$&</a>')
  .replace(/(\d) (?=₸|\d{3}\b|мм?\b|минут|час|перев|дел|счёт|раз|ноября)/g, '$1&nbsp;');

if (process.argv[1] === fileURLToPath(import.meta.url)) build();
