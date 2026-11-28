// IP ElectroLab service worker — keeps the shop usable without a connection.
//
//  • Pages: network first (a new deploy is always picked up when online);
//    offline → the copy saved on the last visit, else /offline.html.
//  • /_next/static, /sounds: cache first — file names change on every deploy.
//  • Product images (Cloudinary): cache first.
//  • API calls are NOT touched: product data is cached by CatalogContext
//    (localStorage), and nothing else (cart, orders, login…) should be cached.
//
// Bump VERSION only when this file's logic changes; old caches are deleted.
const VERSION = 'v1';
const PAGES   = `el-pages-${VERSION}`;
const STATIC  = `el-static-${VERSION}`;
const IMAGES  = `el-img-${VERSION}`;
const LIMITS  = { [PAGES]: 60, [STATIC]: 300, [IMAGES]: 300 };
const PRECACHE = ['/', '/boutique', '/offline.html'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(PAGES).then(c => c.addAll(PRECACHE)).catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = Object.keys(LIMITS);
    for (const name of await caches.keys()) {
      if (name.startsWith('el-') && !keep.includes(name)) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/admin')) return;
    if (req.mode === 'navigate') return event.respondWith(page(req));
    if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/sounds/')) {
      return event.respondWith(cacheFirst(req, STATIC));
    }
    return;
  }

  if (url.hostname === 'res.cloudinary.com') {
    // Fetch as CORS (Cloudinary allows it) so the cache stores the real
    // response, not an opaque one that browsers count as several MB each.
    const cors = new Request(req.url, { mode: 'cors', credentials: 'omit' });
    return event.respondWith(cacheFirst(cors, IMAGES));
  }
});

async function page(req) {
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(req);
    if (res.ok && !res.redirected && res.type === 'basic') {
      cache.put(req, res.clone()).then(() => trim(PAGES));
    }
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true }))
        || (await cache.match('/offline.html'))
        || Response.error();
  }
}

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone()).then(() => trim(name));
  return res;
}

/** Drop the oldest entries beyond the cache's limit. */
async function trim(name) {
  const cache = await caches.open(name);
  const keys  = await cache.keys();
  for (let i = 0; i < keys.length - LIMITS[name]; i++) await cache.delete(keys[i]);
}
