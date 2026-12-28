const RELOADED = "localvoice-reloaded";

/**
 * Register the service worker. On the first visit, reload once as soon as it is in charge,
 * so the page gets the headers that enable multi-threading. Resolves false if a reload is coming.
 * The app also works, more slowly, if this never succeeds.
 */
export async function setUpServiceWorker(): Promise<boolean> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return true;
  try {
    await navigator.serviceWorker.register(new URL("sw.js", document.baseURI));
    if (globalThis.crossOriginIsolated || sessionStorage.getItem(RELOADED)) return true;
    if (!navigator.serviceWorker.controller) {
      const controlled = await Promise.race([
        new Promise<boolean>((resolve) =>
          navigator.serviceWorker.addEventListener("controllerchange", () => resolve(true), { once: true }),
        ),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 8000)),
      ]);
      if (!controlled) return true;
    }
    sessionStorage.setItem(RELOADED, "1");
    location.reload();
    return false;
  } catch {
    return true;
  }
}
