/* J4 MOVIES first-party ad/tracker request filter. */
const BLOCKED_HOSTS = [
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com',
  'adservice.google.com', 'adservice.google.co.uk', 'google-analytics.com',
  'googletagmanager.com', 'adnxs.com', 'adsrvr.org', 'advertising.com',
  'adform.net', 'criteo.com', 'taboola.com', 'outbrain.com',
  'popads.net', 'popcash.net', 'propellerads.com', 'exoclick.com',
  'adsterra.com', 'hilltopads.net', 'trafficjunky.net', 'juicyads.com',
  'onclicka.com', 'richads.com', 'pushground.com', 'evadav.com',
  'monetag.com', 'yllix.com', 'adcash.com', 'media.net', 'ad-delivery.net',
  'ad-maven.com', 'adskeeper.co.uk', 'bidvertiser.com', 'clickadu.com',
  'clickaine.com', 'galaksion.com', 'mgid.com', 'revcontent.com',
  'smartadserver.com', 'sovrn.com', 'teads.tv', 'zedo.com', 'zemanta.com'
]

function isBlocked(url) {
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  return BLOCKED_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`))
}

self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  let url
  try { url = new URL(event.request.url) } catch { return }
  if ((url.protocol === 'http:' || url.protocol === 'https:') && isBlocked(url)) {
    event.respondWith(new Response(null, {
      status: 204,
      statusText: 'Blocked by J4 MOVIES',
      headers: { 'Cache-Control': 'no-store' }
    }))
  }
})
