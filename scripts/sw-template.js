// 星曆 service worker. scripts/pwa.ts fills in CACHE and PRECACHE at build
// time: every file of the build, so the whole app works offline once loaded.
/* global self, caches, fetch, URL, Response */
const CACHE = '__CACHE__'
const PRECACHE = __PRECACHE__

// The preview of the next release is built into dev/ under the site, on the same origin, with a
// worker of its own (its caches are named chroniq-dev-…, scripts/pwa.ts). The two sites keep apart:
// the release's worker leaves dev/ alone, and each drops only its own old caches.
const PREVIEW = CACHE.startsWith('chroniq-dev-')
const ownCache = (key) => (PREVIEW ? key.startsWith('chroniq-dev-') : key.startsWith('chroniq-') && !key.startsWith('chroniq-dev-'))
const scope = () => (self.registration ? self.registration.scope : `${self.location.origin}/`)

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // Past the browser's own cache: GitHub Pages lets it keep files ten minutes, and a worker
      // filled from it could hold the last build's page, so updating would show the old one again
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })))),
  )
})

// Wait for existing controlled pages to close before activation. Their lazy
// imports still reference the previous build and need its cache until then.
// Or for the viewer to say so (the 有新版本 bar), whereupon every open page reloads.
self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ownCache(k) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

/** Network, but give up after `ms` so a bad connection falls back to the cache quickly. */
const fetchWithin = (request, ms) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    fetch(request).then(
      (response) => {
        clearTimeout(timer)
        resolve(response)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  if (!PREVIEW && request.url.startsWith(`${scope()}dev/`)) return

  // Serve the HTML installed with this worker, never mix it with a newer build.
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE).then(async (cache) =>
        (await cache.match('./')) || fetchWithin(request, 4000),
      ),
    )
    return
  }

  // Built files have content hashes in their names, so a cached copy is always right.
  event.respondWith(
    // These are same-origin static files. Precache requests and module/font
    // requests can carry different Origin headers under Vary: Origin.
    caches.match(request, { ignoreSearch: true, ignoreVary: true }).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone()
            event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)))
          }
          return response
        }),
    ),
  )
})
