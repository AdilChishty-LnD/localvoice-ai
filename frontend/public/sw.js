/*
 * LocalVoice service worker. Two jobs:
 *  1. Offline: keep the app shell so the site opens without a connection.
 *  2. Speed: GitHub Pages cannot send the COOP/COEP headers that browsers require
 *     for multi-threaded WebAssembly, so they are added to this site's responses here.
 * The Vite build fills in the version and file list below.
 */
const VERSION = "__VERSION__";
const PRECACHE = self.__PRECACHE__ || [];
const SHELL = `localvoice-shell-${VERSION}`;
const RUNTIME = "localvoice-runtime-v1";

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src __CONNECT_SRC__",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("localvoice-shell-") && key !== SHELL) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

function isolate(response) {
  if (!response || response.status === 0 || response.type === "opaque") return response;
  const headers = new Headers(response.headers);
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  headers.set("Content-Security-Policy", CSP);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function networkFirst(request, fallbackUrl) {
  try {
    // By URL: browsers reject a navigation request that is re-sent with options.
    const fresh = await fetch(request.url, { cache: "no-cache" });
    if (fresh.ok) return fresh;
    return (await caches.match(fallbackUrl)) || fresh;
  } catch (error) {
    const cached = await caches.match(fallbackUrl);
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request.url);
  if (cached) return cached;
  const fresh = await fetch(request);
  if (fresh.status === 200) {
    const cache = await caches.open(RUNTIME);
    // A full disk must not break the page.
    await cache.put(request.url, fresh.clone()).catch(() => {});
  }
  return fresh;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Model downloads go straight to the model host; the app caches them itself.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (!url.href.startsWith(self.registration.scope)) return;
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, new URL("./index.html", self.registration.scope).href).then(isolate));
  } else if (url.pathname.includes("/assets/")) {
    event.respondWith(cacheFirst(request).then(isolate)); // file names contain a content hash
  } else {
    event.respondWith(networkFirst(request, request.url).then(isolate));
  }
});
