/* OhmZone service worker (2026-12-24)
 * Offline shell only: precaches the four homepages + icons/manifests,
 * runtime-caches visited tool pages. Navigations are network-first and
 * cached under the bare pathname (query stripped), so shared-result
 * parameters and stale calculation inputs are never served from cache;
 * results are computed in the page and inputs autosave to localStorage.
 * API/admin/ad traffic is never cached. */
'use strict';

var VERSION = 'oz-v3-20261227';
var PRECACHE = [
  '/',
  '/fr/',
  '/zh/',
  '/es/',
  '/manifest.json',
  '/manifest-fr.json',
  '/manifest-zh.json',
  '/manifest-es.json',
  '/icon-192.png',
  '/icon.svg',
  '/icon-180.png',
  '/icon-32.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION).then(function (cache) {
      return Promise.all(PRECACHE.map(function (url) {
        return cache.add(url).catch(function () { /* one miss must not block install */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === VERSION ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isCacheableAsset(pathname) {
  return /\.(png|jpg|jpeg|svg|ico|json|css|js|woff2?)$/i.test(pathname);
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; // ads/fonts/analytics: network only
  if (url.pathname.indexOf('/api/') === 0 ||
      url.pathname === '/admin-stats.html' ||
      url.pathname === '/ads.txt' ||
      url.pathname === '/sw.js') return;
  // Embed（?embed=任意值）永不进/出壳缓存：文档缓存键是裸 pathname（去 query），
  // embed 响应带 frame-ancestors */noindex 头，串给普通访客会弱化点击劫持
  // 防护；反之普通版缓存（frame-ancestors 'self'）串给 iframe 会挡住嵌入。
  // 故 embed 导航一律走网络（Sam 门禁B-4 缓存键区分）。
  if (url.searchParams.has('embed')) return;

  var isDocument = req.mode === 'navigate' || req.destination === 'document' ||
    /\.html$/i.test(url.pathname) || url.pathname.endsWith('/');
  if (isDocument) {
    // Network-first; cache the shell under the bare pathname (no query).
    var key = url.pathname === '/index.html' ? '/' : url.pathname;
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(VERSION).then(function (cache) { cache.put(key, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(key).then(function (hit) {
          if (hit) return hit;
          var m = url.pathname.match(/^\/(fr|zh|es)\//);
          return caches.match(m ? '/' + m[1] + '/' : '/');
        });
      })
    );
    return;
  }

  if (isCacheableAsset(url.pathname)) {
    // Stale-while-revalidate for icons/manifests/static assets.
    event.respondWith(
      caches.match(url.pathname).then(function (hit) {
        var network = fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(VERSION).then(function (cache) { cache.put(url.pathname, copy); });
          }
          return res;
        }).catch(function () { return hit; });
        return hit || network;
      })
    );
  }
});
