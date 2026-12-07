/* sw.js - Service Worker (GitHub Pages friendly) */
"use strict";

const VERSION = "cinemabattle-studio-v3";
const STATIC_CACHE = `static-${VERSION}`;
const RUNTIME_CACHE = `runtime-${VERSION}`;

const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./script.js?v=online1",
  "./online.js?v=online1",
  "./firebase-config.js",
  "./styles.css?v=studio3",
  "./manifest.json",
  "./manifest.json?v=studio2",
  "./icon.png",
  "./filmes.csv"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC_CACHE);
    await cache.addAll(STATIC_ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => (k.startsWith("static-cinemabattle-") || k.startsWith("runtime-cinemabattle-")) && k !== STATIC_CACHE && k !== RUNTIME_CACHE)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

async function staleWhileRevalidate(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request)
    .then((res) => {
      // só cacheia responses ok
      if (res && (res.ok || res.type === "opaque")) cache.put(request, res.clone());
      return res;
    })
    .catch(() => cached);

  return cached || fetchPromise;
}

async function cacheFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const res = await fetch(request);
    if (res && (res.ok || res.type === "opaque")) cache.put(request, res.clone());
    return res;
  } catch (e) {
    return cached || Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && !url.href.startsWith(self.registration.scope)) return;

  if (req.method !== "GET") return;
  // Firebase e demais serviços externos devem acessar a rede sem cache do app.
  if (url.origin !== self.location.origin && url.hostname !== "image.tmdb.org") return;

  // App Shell para navegação (SPA-like): sempre devolve index do cache
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match("./index.html");
      try {
        const fresh = await fetch(req);
        return fresh;
      } catch {
        return cached || Response.error();
      }
    })());
    return;
  }

  // TMDB posters (runtime cache-first)
  if (url.hostname === "image.tmdb.org") {
    event.respondWith(cacheFirst(req));
    return;
  }

  // Mesma origem: assets (stale-while-revalidate)
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      // JavaScript, CSS e configuração sempre tentam a rede antes do cache.
      if (/\.(js|css)$/.test(url.pathname)) {
        try { const res = await fetch(req, {cache:"no-store"}); if(res.ok){ const c=await caches.open(STATIC_CACHE); await c.put(req,res.clone()); } return res; }
        catch { return (await caches.match(req)) || Response.error(); }
      }
      // arquivos “core” preferem static cache
      const staticCache = await caches.open(STATIC_CACHE);
      const hit = await staticCache.match(req);
      if (hit) return hit;

      return staleWhileRevalidate(req);
    })());
    return;
  }

  // Outros: tenta rede
  event.respondWith(fetch(req));
});


