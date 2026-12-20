// Service worker: push notifications + cache-first for immutable static assets only.
// It never caches API responses (they carry other members' data) and never serves stale HTML:
// navigations and /api/* always go to the network.

const ASSETS_CACHE = 'pirokaapp-assets-v2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n !== ASSETS_CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

const isImmutableAsset = (url) =>
  url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname === '/icon.svg';

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !isImmutableAsset(url)) return;

  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          if (response.ok) caches.open(ASSETS_CACHE).then((c) => c.put(request, response.clone()));
          return response;
        }),
    ),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('push', (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      // /icon-192 is the generated glossy mark (app/icon-192 route, same source as
      // the manifest icons). The old default pointed at a static file under
      // public/icons that still carries the pre-glossy flat mark.
      icon: data.icon || '/icon-192',
      badge: data.badge || '/icon-192',
      tag: data.tag || 'default',
      data: data.data || {},
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const urlToOpen = event.notification.data.url || '/app';
  event.waitUntil(
    clients.matchAll({ type: 'window' }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url === urlToOpen) return client.focus();
      }
      return clients.openWindow(urlToOpen);
    }),
  );
});
