const CACHE = 'aibit-public-v1';
const PUBLIC_FILES = ['/offline.html', '/aibit-logo.png', '/icons/app-192.png', '/icons/app-512.png', '/icons/app-maskable-512.png'];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PUBLIC_FILES))); });
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('aibit-public-') && key !== CACHE).map(key => caches.delete(key)))), self.clients.claim()]));
});
self.addEventListener('message', event => { if (event.data?.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  // Email, authenticated requests, API responses and file downloads are never cached.
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('Authorization') || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match('/offline.html')) || new Response('You are offline.', { status: 503 })));
    return;
  }
  if (url.pathname.startsWith('/assets/') || PUBLIC_FILES.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE), cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') { await cache.put(request, response.clone()); const keys = await cache.keys(); if (keys.length > 80) await cache.delete(keys.find(key => new URL(key.url).pathname.startsWith('/assets/')) || keys[0]); }
      return response;
    })());
  }
});
