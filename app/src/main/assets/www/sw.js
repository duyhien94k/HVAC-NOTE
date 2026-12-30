const CACHE_NAME = 'so-tay-hvac-v2.0.27';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './styles-modals.css',
  './styles-overrides.css',
  './styles-tools.css',
  './custom-select.css',
  './confirm-dialog.css',
  './time-picker.css',
  './styles-motion.css',
  './icons.js',
  './app.js',
  './motion.js',
  './custom-select.js',
  './confirm-dialog.js',
  './time-picker.js',
  './address-tools.js',
  './storage.js',
  './backup-crypto.js',
  './quote.js',
  './shsc.js',
  './jobs.js',
  './version.js',
  './qr.js',
  './manifest.webmanifest',
  './icons/app-logo.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png',
  './data/brands.js',
  './data/taxonomy.js',
  './data/codes_residential.js',
  './data/codes_industrial.js',
  './data/codes_ac_blink.js',
  './data/codes_ac_extended.js',
  './data/codes_washer.js',
  './data/codes_fridge.js',
  './data/toolsData.js',
  './data/remoteCodes.js',
  './data/tipsData.js',
  './logos/daikin.svg',
  './logos/panasonic.svg',
  './logos/mitsubishi.svg',
  './logos/mhi.svg',
  './logos/lg.svg',
  './logos/samsung.svg',
  './logos/toshiba.svg',
  './logos/electrolux.svg',
  './logos/hitachi.svg',
  './logos/aqua.png',
  './logos/sharp.svg',
  './logos/reetech.png',
  './logos/nagakawa.png',
  './logos/aux.svg',
  './logos/hisense.svg',
  './logos/gree.svg',
  './logos/midea.svg',
  './logos/casper.png',
  './logos/beko.svg',
  './logos/carrier.svg',
  './logos/trane.svg',
  './logos/york.svg',
  './logos/fujitsu.svg',
  './logos/bosch.svg',
  './logos/haier.svg',
  './logos/whirlpool.svg',
  './logos/funiki.svg',
  './logos/tcl.svg',
  './logos/comfee.svg',
  './logos/sumikura.svg',
  './logos/kangaroo.svg',
  './logos/hikawa.svg',
  './logos/asanzo.svg',
  './logos/akito.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin || reqUrl.pathname.endsWith('/version.json') || reqUrl.pathname.endsWith('/ota-www.zip')) {
    return;
  }

  const isAppShell =
    event.request.mode === 'navigate' ||
    reqUrl.pathname === '/' ||
    reqUrl.pathname.endsWith('.html') ||
    reqUrl.pathname.endsWith('.css') ||
    reqUrl.pathname.endsWith('.js');

  if (isAppShell) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return res;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (!res || res.status !== 200 || res.type !== 'basic') return res;
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
