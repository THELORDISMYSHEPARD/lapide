// Keeps the public app on the device. build/public.py fills in the names; a new version gets new names and takes over at once; public.js then loads the page again.
const SHELL = 'app-ed80e7fd9f', BOOK = 'book-d5f1bc36b4', FONTS = 'fonts', FILES = ["app.js", "heads.json", "icon-180-94acb81c.png", "icon-192-d1bf8fb2.png", "icon-512-be7f07bf.png", "index.html", "manifest.webmanifest", "meta.json", "names.json", "new.json", "painting.jpg", "public.js", "red.json", "search.js", "sources.js", "suggest.json", "topics.js", "x.json"];
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => /^(app|book)-/.test(k) && k !== SHELL && k !== BOOK).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), own = u.origin === location.origin, font = /(^|\.)(googleapis|gstatic)\.com$/.test(u.hostname); if (e.request.method !== 'GET' || !(own || font)) return;
  if (own && !u.pathname.startsWith(new URL('./', location).pathname)) return;
  e.respondWith((async () => {
    if (e.request.mode === 'navigate') return await (await caches.open(SHELL)).match('index.html') || fetch(e.request);
    const old = await caches.match(e.request, { ignoreVary: true }); if (old) return old;
    const r = await fetch(e.request), keep = font ? FONTS : u.pathname.includes('/' + BOOK + '/') ? BOOK : null;
    if (keep && (r.ok || r.type === 'opaque')) { const copy = r.clone(); e.waitUntil(caches.open(keep).then(c => c.put(e.request, copy)).catch(() => { })); } return r;
  })());
});
