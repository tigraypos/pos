var CACHE_NAME = 'tigray-pos-v5';
var ASSETS = [
  './index.html',
  './hotel.html',
  './shop.html',
  './menu.html',
  './settings.html',
  './staff.html',
  './app.js',
  './qr.js',
  './style.css',
  './icon.png',
  './icon-192.png',
  './icon-512.png',
  './manifest.json'
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // አንድ ፋይል ቢጎድል እንኳ ሲስተሙ install እንዳይወድቅ በተናጠል ይጨምራል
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
  if (e.request.url.indexOf('firebaseio.com') !== -1) return;
  e.respondWith(
    fetch(e.request).catch(function () {
      return caches.match(e.request);
    })
  );
});
