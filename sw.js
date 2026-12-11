var CACHE_NAME = 'tigray-pos-v1';
var ASSETS = [
  './index.html',
  './hotel.html',
  './shop.html',
  './menu.html',
  './settings.html',
  './staff.html',
  './app.js',
  './qr.js',
  './auth.js',
  './style.css',
  './manifest.json',
  './icon.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(ASSETS.map(function (a) {
        return cache.add(a).catch(function () {});
      }));
    })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE_NAME; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  // Firebase እና Google APIs አትcache አድርግ
  if (e.request.url.indexOf('firebaseio.com') !== -1 || 
      e.request.url.indexOf('googleapis.com') !== -1 ||
      e.request.url.indexOf('identitytoolkit') !== -1 ||
      e.request.url.indexOf('securetoken') !== -1) return;
  
  // ✅ ለHTML ገጾች - Network first (አዲስ ይሁን)
  if (e.request.mode === 'navigate' || e.request.destination === 'document') {
    e.respondWith(
      fetch(e.request).catch(function () {
        return caches.match(e.request, { ignoreSearch: true });
      })
    );
    return;
  }
  
  // ✅ ለሌሎች ፋይሎች (CSS, JS, ምስሎች) - Cache first
  e.respondWith(
    caches.match(e.request).then(function (cached) {
      if (cached) return cached;
      return fetch(e.request).then(function (fetchRes) {
        // ስኬታማ ከሆነ cache አድርግ
        if (fetchRes && fetchRes.status === 200) {
          var clone = fetchRes.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(e.request, clone);
          });
        }
        return fetchRes;
      });
    })
  );
});