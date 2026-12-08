var CACHE_NAME = 'tigray-pos-v3';
var ASSETS = [
  './index.html',
  './hotel.html',
  './shop.html',
  './menu.html',
  './settings.html',
  './staff.html',
  './app.js',
  './qr.js',
  './style.css'
];

// የመጀመሪያ ጊዜ ሲጫን ፋይሎችን ማስቀመጥ (Caching)
self.addEventListener('install', function (e) {
  self.skipWaiting(); // አዲሱ Service Worker ወዲያውኑ እንዲሰራ
  e.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(ASSETS);
    })
  );
});

// አሮጌ ካሼዎችን ማጽዳት
self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (cacheNames) {
      return Promise.all(
        cacheNames.map(function (cacheName) {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

// Network-First Strategy (ኢንተርኔት ካለ አዲሱን ይመጣል፣ ከሌለ ካሼውን ይጠቀማል)
self.addEventListener('fetch', function (e) {
  // Firebase ጥያቄዎችን መተው (ሁልጊዜ በቀጥታ እንዲሄዱ)
  if (e.request.url.indexOf('firebaseio.com') !== -1) return;

  e.respondWith(
    fetch(e.request)
      .then(function (response) {
        // የተሳካ ምላሽ ከሆነ ካሼ ውስጥ አስቀምጥ
        if (response && response.status === 200 && response.type === 'basic') {
          var responseClone = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(e.request, responseClone);
          });
        }
        return response;
      })
      .catch(function () {
        // ኢንተርኔት ከሌለ ካሼ ውስጥ ፈልግ
        return caches.match(e.request);
      })
  );
});