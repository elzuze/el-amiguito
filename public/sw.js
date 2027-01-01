// Service worker: permite instalar El Amiguito como app y abrirla aunque se corte internet un momento.
// Primero intenta la red (siempre la versión más nueva); si no hay conexión, usa la última copia guardada.
// Nunca guarda respuestas de la API (pedidos, ventas, personal): esos datos solo viven en el servidor.
const CACHE = 'el-amiguito-v27';
const BASE = ['/', '/index.html', '/styles.css', '/app.js', '/manifest.webmanifest',
  '/img/logo.webp', '/img/logo-cabecera.webp', '/img/insignia.webp', '/img/icono-192.png', '/img/icono-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request);
      // solo se guarda la app real (no la página de "acceso restringido")
      if (r.ok && BASE.includes(url.pathname) && !r.headers.get('Cache-Control')?.includes('no-store')) {
        const copia = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copia));
      }
      return r;
    } catch {
      const guardada = await caches.match(e.request) || (e.request.mode === 'navigate' && await caches.match('/'));
      return guardada || Response.error();
    }
  })());
});

// al tocar una notificación se vuelve a la app
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((v) => (v[0] ? v[0].focus() : self.clients.openWindow('/'))));
});
