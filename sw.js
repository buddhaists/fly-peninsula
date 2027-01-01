// 離線快取。更新網站內容時，請修改 VERSION 讓使用者取得新版
const VERSION = 'v1.0.1', CACHE = 'fly-peninsula-' + VERSION;
const FILES = ['./', 'index.html', 'manifest.json', 'css/style.css',
  ...['main', 'world', 'kit', 'scenery', 'actors', 'data', 'panels', 'audio', 'voice', 'live'].map(f => `js/${f}.js`),
  ...['three.module.min.js', 'three.core.min.js', 'OrbitControls.js', 'BufferGeometryUtils.js', 'gsap.min.js', 'Tone.js'].map(f => `vendor/${f}`),
  'assets/height.bin', 'assets/albedo.jpg', 'assets/icons/icon.svg', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('fly-peninsula-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // 即時氣象由程式自行處理離線備援
  const hit = () => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined));
  if (/\/(vendor|assets)\//.test(u.pathname)) { e.respondWith(hit().then(r => r || fetch(e.request))); return; }
  // 頁面、樣式與程式：網路優先，3 秒無回應或離線時使用快取
  e.respondWith((async () => {
    const net = fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); } return r; });
    try { return await Promise.race([net, new Promise((_, no) => setTimeout(no, 3000))]); } catch { return (await hit()) || net; }
  })());
});
