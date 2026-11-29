// Service worker de Edificio al Día: hace que cada link corto se pueda instalar como app
// y que el ícono abra aunque no haya conexión (muestra un aviso en vez de la página de error del navegador).
// Solo guarda las páginas lanzadoras y los íconos de este sitio; la aplicación en sí (Apps Script) siempre se pide en línea.
const CACHE = 'eda-v1';
const BASE = ['icono-180.png', 'icono-192.png', 'icono-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE.map(f => new URL(f, self.registration.scope).href))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const SIN_RED = '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<title>Sin conexión · Edificio al Día</title><style>body{margin:0;font-family:Georgia,serif;background:#f3f2f2;color:#201e1d;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px}'
  + 'button{font:inherit;padding:10px 18px;border:0;border-radius:4px;background:#006786;color:#fff;margin-top:12px}</style></head>'
  + '<body><div><h1>Sin conexión</h1><p>Edificio al Día necesita internet para mostrar los datos de tu edificio.</p><button onclick="location.reload()">Reintentar</button></div></body></html>';

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Páginas: primero la red (así siempre se ve la versión actual); si no hay red, la copia guardada o el aviso.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return r; })
      .catch(() => caches.match(req).then(r => r || new Response(SIN_RED, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))));
    return;
  }
  // Íconos y manifiestos: lo guardado primero, y se actualiza en segundo plano.
  if (/\.(png|webmanifest)$/.test(new URL(req.url).pathname)) {
    e.respondWith(caches.match(req).then(hit => {
      const red = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return r; }).catch(() => hit);
      return hit || red;
    }));
  }
});
