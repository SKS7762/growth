// Network-first: when online you ALWAYS get the newest files; offline falls back to the saved copy.
const VERSION = 'v12';
const CACHE = 'growth-' + VERSION;
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'onboarding.js', 'cloud.js', 'journal.js', 'journal.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  // cache:'reload' skips the browser's 10-minute HTTP cache so we never save stale files
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => r.ok && c.put(u, r))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    (await caches.keys()).filter(k => k !== CACHE).forEach(k => caches.delete(k));
    await self.clients.claim();
    // refresh any page still showing an old version
    (await self.clients.matchAll({ type: 'window' })).forEach(c => { try { c.navigate(c.url); } catch (_) { } });
  })());
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(new Request(e.request, { cache: 'no-cache' }));
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (_) {
      return (await c.match(e.request, { ignoreSearch: true })) || (await c.match('index.html'));
    }
  })());
});

// Ringing reminders: the server sends a push, we show it (works with the app closed / phone locked)
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (_) { d = { title: 'Growth', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Growth', { body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: d.tag || undefined, data: { url: d.url || './' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) if ('focus' in c) return c.focus();
    return self.clients.openWindow('./');
  })());
});
