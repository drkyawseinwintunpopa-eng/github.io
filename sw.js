/* ============================================================================
 * Popa Mountain Park Portal — Android PWA Service Worker (GitHub Auto-Update)
 * Strategy:
 *   - HTML & Manifest: Network-First (no-cache) -> Auto-updates immediately
 *     whenever you upload new HTML files to GitHub, with instant Offline Fallback!
 *   - Cloud Sync / Drive / Gmail APIs: Network-Only (never cached).
 *   - Icons / Fonts / CSS: Stale-While-Revalidate for fast & offline launches.
 * ============================================================================ */
const CACHE_NAME = 'popa-park-pwa-v1';

const CORE_ASSETS = [
  './',
  './index.html',
  './01_Main.html',
  './02_Admin.html',
  './03_Operations.html',
  './04_Finance.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon.svg'
];

// Install: Pre-cache all 5 HTML pages + icons for full offline capability
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        CORE_ASSETS.map((url) =>
          fetch(new Request(url, { cache: 'no-cache' }))
            .then((res) => { if (res && res.ok) return cache.put(url, res); })
            .catch(() => {})
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// Activate: Clean up any old caches and claim clients immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// Listen for SKIP_WAITING message from the page
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Fetch routing
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never cache Google Apps Script (AD_Db_Sync), Google Drive, or Gmail endpoints
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com') ||
    url.hostname.includes('docs.google.com') ||
    url.hostname.includes('drive.google.com') ||
    url.hostname.includes('mail.google.com')
  ) {
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isHtmlOrNav =
    req.mode === 'navigate' ||
    (isSameOrigin && (url.pathname.endsWith('.html') || url.pathname.endsWith('/') || url.pathname.endsWith('.webmanifest')));

  // 1. HTML Pages & Manifest -> NETWORK-FIRST (always pulls latest GitHub update!)
  if (isHtmlOrNav) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return networkRes;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true })
            .then((cached) => cached || caches.match('./index.html'))
        )
    );
    return;
  }

  // 2. Icons, Fonts, Tailwind CDN -> STALE-WHILE-REVALIDATE (fast + offline safe)
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return networkRes;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
