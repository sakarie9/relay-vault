import { validate } from './catalog.js';

// CacheStorage is shared by all Pages projects on the same origin.
const scope = self.registration.scope;
const prefix = `zhongy:${scope}:`;
const SHELL_VERSION = self.__RV_SHELL_VERSION__ || '__SHELL_VERSION__';
const current = prefix + SHELL_VERSION;
const absolute = (path) => new URL(path, scope).href;
const catalog = absolute('data/catalog.json');
const shell = new Set(
  [
    'index.html',
    'style.css',
    'app.js',
    'vault.css',
    'vault.js',
    'catalog.js',
    'manifest.webmanifest',
    'icons/icon.svg',
    'icons/apple-touch-icon.png',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/maskable-512.png',
  ].map(absolute),
);

async function download(url, cache) {
  const response = await fetch(url, {
    cache: url === catalog ? 'no-cache' : 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
  if (url === catalog) validate(await response.clone().json());
  else if (!url.endsWith('.html') && response.headers.get('Content-Type')?.includes('text/html')) {
    throw new Error('Unexpected HTML fallback');
  }
  // A full cache must not prevent use of a valid network response.
  await cache.put(url, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(current);
      await cache.addAll(
        [...shell].map((url) => {
          const asset = /^[a-f0-9]{20}$/.test(SHELL_VERSION) ? `${url}?v=${SHELL_VERSION}` : url;
          return new Request(asset, { cache: 'reload', signal: AbortSignal.timeout(45000) });
        }),
      );
      // Allow the shell to install even during a catalog outage.
      try {
        await download(catalog, cache);
      } catch {
        const previous = await caches.match(catalog);
        if (previous) {
          try {
            validate(await previous.clone().json());
            await cache.put(catalog, previous);
          } catch {
            /* A newer schema may reject an old snapshot. */
          }
        }
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((n) => n.startsWith(prefix) && n !== current).map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

async function serve(url) {
  const cache = await caches.open(current);
  // Only versioned deployments have an immutable shell. Local previews stay network-first.
  if (url !== catalog && /^[a-f0-9]{20}$/.test(SHELL_VERSION)) {
    const asset = await cache.match(url, { ignoreSearch: true });
    if (asset) return asset;
  }
  try {
    return await download(url, cache);
  } catch {
    const saved = await cache.match(url);
    if (!saved) return Response.error();
    if (url !== catalog) return saved;
    return new Response(saved.body, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Catalog-Source': 'cache',
      },
    });
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const target = new URL(request.url);
  target.search = target.hash = '';
  const url = target.href === scope ? absolute('index.html') : target.href;
  // Only public, known assets: never cache user exports or upstream API calls.
  if (url === catalog || shell.has(url)) {
    event.respondWith(serve(url));
    return;
  }
});
