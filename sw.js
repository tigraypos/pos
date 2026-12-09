var CACHE_NAME = 'tigray-pos-v4';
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
  './icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(ASSETS);
    })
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