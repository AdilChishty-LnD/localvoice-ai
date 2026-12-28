import type { AssetRef } from "../config/models";

export const MODEL_CACHE = "localvoice-models-v1";
const ATTEMPTS = 4;

async function openCache(): Promise<Cache | null> {
  try {
    return await caches.open(MODEL_CACHE);
  } catch {
    return null; // Some private-browsing modes block storage; the app still works, uncached.
  }
}

async function sha256(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Download into one preallocated buffer, resuming with Range requests after a dropped connection. */
async function download(ref: AssetRef, onBytes: (loaded: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const out = new Uint8Array(ref.size);
  let received = 0;
  let lastError: unknown;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)));
    try {
      const res = await fetch(ref.url, received > 0 ? { headers: { Range: `bytes=${received}-` } } : undefined);
      if (!res.ok || !res.body) throw new Error(`The model host answered ${res.status}`);
      if (res.status !== 206) received = 0;
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (received + value.length > ref.size) throw new Error("Model file is larger than expected");
        out.set(value, received);
        received += value.length;
        onBytes(received);
      }
      if (received === ref.size) return out;
      throw new Error("The download ended early");
    } catch (error) {
      lastError = error;
    }
  }
  const reason = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(
    `Could not download the voice model (${reason}). Check your connection. If it keeps failing, your network may block ${new URL(ref.url).host}.`,
  );
}

export async function loadAsset(
  ref: AssetRef,
  onBytes: (loaded: number) => void = () => {},
): Promise<Uint8Array<ArrayBuffer>> {
  const cache = await openCache();
  const hit = await cache?.match(ref.url);
  if (hit) {
    const data = new Uint8Array(await hit.arrayBuffer());
    if (data.length === ref.size) {
      onBytes(ref.size);
      return data;
    }
    await cache?.delete(ref.url);
  }
  const data = await download(ref, onBytes);
  if (ref.sha256 && (await sha256(data)) !== ref.sha256) {
    throw new Error("A downloaded model file failed its integrity check, so it was not used. Please try again.");
  }
  try {
    await cache?.put(ref.url, new Response(data, { headers: { "Content-Length": String(ref.size) } }));
  } catch {
    // Storage quota is full: continue from memory and download again next time.
  }
  return data;
}

/** Load a named set of files in parallel while reporting combined progress. */
export async function loadAssets<K extends string>(
  refs: Record<K, AssetRef>,
  onProgress: (loaded: number, total: number) => void,
): Promise<Record<K, Uint8Array<ArrayBuffer>>> {
  const entries = Object.entries(refs) as [K, AssetRef][];
  const total = entries.reduce((sum, [, r]) => sum + r.size, 0);
  const loaded = new Map<K, number>();
  let last = 0;
  const results = await Promise.all(
    entries.map(async ([key, ref]) => {
      const data = await loadAsset(ref, (bytes) => {
        loaded.set(key, bytes);
        const now = performance.now();
        const sum = [...loaded.values()].reduce((a, b) => a + b, 0);
        if (now - last > 80 || sum === total) {
          last = now;
          onProgress(sum, total);
        }
      });
      return [key, data] as const;
    }),
  );
  return Object.fromEntries(results) as Record<K, Uint8Array<ArrayBuffer>>;
}

export async function areCached(refs: AssetRef[]): Promise<boolean> {
  const cache = await openCache();
  if (!cache) return false;
  const hits = await Promise.all(refs.map((r) => cache.match(r.url)));
  return hits.every(Boolean);
}
