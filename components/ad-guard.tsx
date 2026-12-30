'use client'

import { useEffect } from 'react'

/**
 * First-party anti-ad / anti-popup guard for J4 MOVIES.
 *
 * It blocks known ad-network requests initiated by the J4 MOVIES document,
 * removes common injected ad elements, and suppresses script-opened popups.
 * Browser same-origin rules prevent this code from inspecting or filtering the
 * contents/network requests of a cross-origin streaming iframe.
 */
const BLOCKED_HOSTS = [
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com',
  'adservice.google.com', 'adservice.google.co.uk', 'google-analytics.com',
  'googletagmanager.com', 'adnxs.com', 'adsrvr.org', 'advertising.com',
  'adform.net', 'criteo.com', 'taboola.com', 'outbrain.com',
  'popads.net', 'popcash.net', 'propellerads.com', 'exoclick.com',
  'adsterra.com', 'hilltopads.net', 'trafficjunky.net',
  'juicyads.com', 'onclicka.com', 'richads.com', 'pushground.com',
  'evadav.com', 'monetag.com', 'yllix.com', 'adcash.com', 'media.net',
  'ad-delivery.net', 'ad-maven.com', 'adskeeper.co.uk', 'bidvertiser.com',
  'clickadu.com', 'clickaine.com', 'galaksion.com', 'mgid.com', 'revcontent.com',
  'smartadserver.com', 'sovrn.com', 'teads.tv', 'zedo.com', 'zemanta.com',
]

const AD_ELEMENT_SELECTOR = [
  'ins.adsbygoogle', '[data-ad-slot]', '[data-ad-client]',
  '[id^="google_ads"]', '[id*="ad-container" i]', '[class*="ad-container" i]',
  '[class*="ad-banner" i]', '[class*="ad-wrapper" i]',
  '[class*="advertisement" i]', '[class*="popunder" i]',
  '[class*="popup-ad" i]', '[id*="popunder" i]',
  '[class*="sponsor" i]', '[id*="sponsor" i]', '[class*="promo-ad" i]',
  '[data-ad]', '[data-advertisement]', '[aria-label*="advert" i]',
  'iframe[src*="doubleclick.net"]', 'iframe[src*="googlesyndication.com"]',
  'iframe[src*="popads.net"]', 'iframe[src*="popcash.net"]',
].join(',')

function getUrl(value: string | URL | Request, base = window.location.href): URL | null {
  try {
    if (value instanceof Request) return new URL(value.url, base)
    return new URL(String(value), base)
  } catch {
    return null
  }
}

function isBlockedUrl(value: string | URL | Request): boolean {
  const url = getUrl(value)
  if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) return false
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  return BLOCKED_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`))
}

export function AdGuard() {
  useEffect(() => {
    const w = window as Window & { __j4AdGuardInstalled?: boolean }
    if (w.__j4AdGuardInstalled) return
    w.__j4AdGuardInstalled = true

    const originalOpen = window.open
    const originalFetch = window.fetch.bind(window)
    const originalXhrOpen = XMLHttpRequest.prototype.open
    const originalBeacon = navigator.sendBeacon?.bind(navigator)

    // Block JavaScript-triggered popups/new tabs. The site's own navigation uses
    // ordinary same-tab links and is unaffected.
    window.open = (() => null) as typeof window.open

    // Stop known ad-network requests from the first-party page. The service
    // worker below adds coverage for resource tags and requests not made by fetch.
    window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      if (isBlockedUrl(input instanceof Request ? input : String(input))) {
        return Promise.resolve(new Response(null, { status: 204, statusText: 'Blocked by J4 MOVIES' }))
      }
      return originalFetch(input, init)
    }) as typeof window.fetch

    XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, ...args: Parameters<XMLHttpRequest['open']>) {
      const [method, url, ...rest] = args
      if (isBlockedUrl(url)) {
        // Use an inert same-origin URL; no request is sent to the ad host.
        return originalXhrOpen.call(this, method, 'about:blank', ...rest)
      }
      return originalXhrOpen.call(this, method, url, ...rest)
    } as typeof XMLHttpRequest.prototype.open

    if (originalBeacon) {
      try {
        navigator.sendBeacon = ((url: string | URL, data?: BodyInit | null) =>
          isBlockedUrl(url) ? true : originalBeacon(url, data)) as typeof navigator.sendBeacon
      } catch { /* Some browsers expose sendBeacon as read-only. */ }
    }

    const removeAds = (root: ParentNode) => {
      root.querySelectorAll(AD_ELEMENT_SELECTOR).forEach((node) => node.remove())
      root.querySelectorAll('iframe[src],script[src],img[src],a[href]').forEach((node) => {
        const attr = node instanceof HTMLAnchorElement ? node.href : (node as HTMLIFrameElement).src
        if (attr && isBlockedUrl(attr) && !node.closest('#j4-player-frame')) node.remove()
      })
    }

    // Register the first-party request filter. It cannot inspect a different-origin iframe.
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('/j4-adblock-sw.js', { scope: '/' }).catch(() => {
        // In-page protections remain active if service workers are unavailable.
      })
    }

    removeAds(document)
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement) {
            if (node.matches(AD_ELEMENT_SELECTOR)) node.remove()
            else removeAds(node)
          }
        })
        if (record.type === 'attributes' && record.target instanceof HTMLElement) {
          const target = record.target as HTMLElement
          const value = target.getAttribute('src') || target.getAttribute('href')
          if (value && isBlockedUrl(value)) target.remove()
        }
      }
    })
    observer.observe(document.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'href'],
    })

    const stopAdNavigation = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (anchor && isBlockedUrl(anchor.href)) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }
    const stopAuxClick = (event: MouseEvent) => {
      if (event.button === 1) {
        const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
        if (anchor && isBlockedUrl(anchor.href)) {
          event.preventDefault()
          event.stopImmediatePropagation()
        }
      }
    }
    document.addEventListener('click', stopAdNavigation, true)
    document.addEventListener('auxclick', stopAuxClick, true)

    return () => {
      observer.disconnect()
      document.removeEventListener('click', stopAdNavigation, true)
      document.removeEventListener('auxclick', stopAuxClick, true)
      window.open = originalOpen
      window.fetch = originalFetch
      XMLHttpRequest.prototype.open = originalXhrOpen
      if (originalBeacon) {
        try { navigator.sendBeacon = originalBeacon } catch { /* Ignore read-only implementations. */ }
      }
      w.__j4AdGuardInstalled = false
    }
  }, [])

  return null
}
