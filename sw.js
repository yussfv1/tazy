// Работа без интернета. Сначала берём свежий файл из сети, а если сети нет, сохранённую копию.
// Здесь только файлы самого приложения. Таблицы, которые открывает человек, сюда не попадают:
// браузер читает их прямо с диска, а не по сети.
const CACHE = 'tazy', PATIENCE = 4000; // сколько ждём медленную сеть, мс

// Список собирает команда «npm run offline», а тест следит, чтобы в нём были все файлы
const FILES = [
  'index.html',
  'manifest.webmanifest',
  'data/transactions.csv',
  'data/crypto.csv',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-apple-180.png',
  'icons/icon-maskable-512.png',
  'icons/icon.svg',
  'styles/base.css',
  'styles/check.css',
  'styles/dog-screen.css',
  'styles/graph.css',
  'styles/report.css',
  'styles/screens.css',
  'styles/window.css',
  'src/core/alibi.js',
  'src/core/analyze.js',
  'src/core/calm.js',
  'src/core/cases.js',
  'src/core/csv.js',
  'src/core/explain.js',
  'src/core/groups.js',
  'src/core/ledger.js',
  'src/core/money-now.js',
  'src/core/next.js',
  'src/core/nose.js',
  'src/core/report.js',
  'src/core/results.js',
  'src/core/roles.js',
  'src/core/score.js',
  'src/core/search.js',
  'src/core/signs/amount.js',
  'src/core/signs/chain.js',
  'src/core/signs/collector.js',
  'src/core/signs/index.js',
  'src/core/signs/night.js',
  'src/core/signs/ring.js',
  'src/core/signs/small.js',
  'src/core/signs/split.js',
  'src/core/signs/teleport.js',
  'src/core/words.js',
  'src/crypto/match.js',
  'src/crypto/read.js',
  'src/crypto/words.js',
  'src/dog/above.js',
  'src/dog/alarms.js',
  'src/dog/desk.js',
  'src/dog/drawing.js',
  'src/dog/duty.js',
  'src/dog/face.js',
  'src/dog/land.js',
  'src/dog/meadow.js',
  'src/dog/run.js',
  'src/dog/show.js',
  'src/dog/slope.js',
  'src/dog/sniff.js',
  'src/dog/steppe.js',
  'src/dog/talk.js',
  'src/dog/trail.js',
  'src/dog/views.js',
  'src/dog/voice.js',
  'src/dog/watch-file.js',
  'src/dog/window.js',
  'src/eyes/letters.js',
  'src/eyes/look.js',
  'src/eyes/read.js',
  'src/eyes/shapes.js',
  'src/eyes/worker.js',
  'src/fox/answers.js',
  'src/fox/check.js',
  'src/fox/coins.js',
  'src/fox/scene.js',
  'src/fox/town.js',
  'src/graph/curve.js',
  'src/graph/draw.js',
  'src/graph/labels.js',
  'src/graph/layout.js',
  'src/graph/paw.js',
  'src/graph/photo.js',
  'src/graph/picture.js',
  'src/main.js',
  'src/report/account-page.js',
  'src/report/account.js',
  'src/report/buttons.js',
  'src/report/content.js',
  'src/report/open.js',
  'src/report/page.js',
  'src/report/sheet.js',
  'src/report/table.js',
  'src/ui/app.js',
  'src/ui/card.js',
  'src/ui/check-screen.js',
  'src/ui/coins-box.js',
  'src/ui/data-screen.js',
  'src/ui/dog-answers.js',
  'src/ui/dog-screen.js',
  'src/ui/dog-settings.js',
  'src/ui/dom.js',
  'src/ui/explain-box.js',
  'src/ui/graph-screen.js',
  'src/ui/install.js',
  'src/ui/lists.js',
  'src/ui/post.js',
  'src/ui/purse.js',
  'src/ui/risks-screen.js',
  'src/ui/rules-screen.js',
  'src/ui/same.js',
  'src/ui/score.js',
  'src/ui/table.js',
  'src/ui/wallet-card.js',
];

self.addEventListener('install', event => event.waitUntil(save()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method === 'GET' && new URL(request.url).origin === self.location.origin) event.respondWith(answer(request));
});

async function save() {
  const cache = await caches.open(CACHE);
  await cache.addAll(['./', ...FILES].map(path => new Request(path, { cache: 'no-cache' })));
  await self.skipWaiting();
}

async function answer(request) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = await fetch(request, { cache: 'no-cache', signal: AbortSignal.timeout(PATIENCE) });
    if (fresh.ok) await cache.put(request, fresh.clone());
    return fresh;
  } catch {
    return await cache.match(request, { ignoreSearch: true }) ?? (request.mode === 'navigate' ? cache.match('./') : Response.error());
  }
}
