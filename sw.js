// sw.js
// Makes the game installable and playable offline. One build is saved as a
// whole and used as a whole, so files of two versions never mix. A new build
// is saved in the background and waits; the page says when to switch
// (js/updates.js), which it only does from the menu.
//
// Publishing replaces BUILD, which is what makes the browser see an update.
// tests/release.test.js checks that FILES is complete.

const BUILD = 'dev';
const PREFIX = 'drawntier-'; // other apps share this github.io address, and so the same cache storage
const OLD_PREFIX = 'borderline-'; // the game's first name
const CACHE = PREFIX + BUILD;

const FILES = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'favicon.svg',
  'data/countries-110m.json',
  'data/flags.json',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'js/achievements.js',
  'js/app.js',
  'js/audio.js',
  'js/clock.js',
  'js/clues.js',
  'js/countries.js',
  'js/daily.js',
  'js/draw.js',
  'js/errors.js',
  'js/game.js',
  'js/geometry.js',
  'js/main.js',
  'js/navigation.js',
  'js/phone.js',
  'js/places.js',
  'js/records.js',
  'js/scoring.js',
  'js/screens/collection.js',
  'js/screens/guess.js',
  'js/screens/handoff.js',
  'js/screens/intro.js',
  'js/screens/menu.js',
  'js/screens/pin.js',
  'js/screens/play.js',
  'js/screens/results.js',
  'js/screens/reveal.js',
  'js/screens/setup.js',
  'js/screens/turns.js',
  'js/settings.js',
  'js/share.js',
  'js/store.js',
  'js/text.js',
  'js/text/en.js',
  'js/text/ro.js',
  'js/theme-init.js',
  'js/updates.js',
  'js/version.js',
  'vendor/topojson-client.min.js',
  'vendor/fonts/fraunces-latin-600-normal.woff2',
  'vendor/fonts/fraunces-latin-700-normal.woff2',
  'vendor/fonts/fraunces-latin-ext-600-normal.woff2',
  'vendor/fonts/fraunces-latin-ext-700-normal.woff2',
];

const old = () => caches.keys().then((names) => names.some((name) => name.startsWith(OLD_PREFIX)));

self.addEventListener('install', (event) => {
  // 'reload' goes past the browser's own cache, which may hold older files.
  event.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
    // Pages from before the Update button can't ask for the switch themselves.
    .then(old).then((found) => found && self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  const mine = (name) => name.startsWith(PREFIX) || name.startsWith(OLD_PREFIX);
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => mine(name) && name !== CACHE).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

// Another open tab may be in the middle of something, still using the old files.
self.addEventListener('message', (event) => {
  if (event.data !== 'switch') return;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((tabs) => {
    const alone = tabs.filter((tab) => tab.url.startsWith(self.registration.scope)).length <= 1;
    event.ports[0]?.postMessage(alone);
    return alone && self.skipWaiting();
  }));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return; // other sites are never saved
  event.respondWith(caches.open(CACHE)
    .then((cache) => cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true }))
    .then((saved) => saved || fetch(request)));
});
