var CACHE_NAME = 'tigray-pos-v12';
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
  
  if (e.request.method !== 'GET' || e.request.url.indexOf('http') !== 0) return;

  // ሁሉም ፋይሎች (HTML, JS, CSS): Network first — ማስተካከያዎች ወዲያው ይደርሳሉ፤ ኢንተርኔት ከሌለ ከ cache ይነበባል
  e.respondWith(
    fetch(e.request).then(function (res) {
      if (res && res.status === 200 && res.type === 'basic') {
        var clone = res.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(e.request, clone); });
      }
      return res;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true });
    })
  );
});
