import type { ModelInfo } from "../config/models";
import type { Backend, BackendPreference } from "../types";

export interface Capabilities {
  wasm: boolean;
  webgpu: boolean;
  gpuName: string | null;
  threads: number;
  isolated: boolean;
  /** Approximate and capped by the browser. Null where the browser does not say. */
  memoryGB: number | null;
  mobile: boolean;
}

// Smallest module that uses a SIMD instruction.
const SIMD = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
]);

interface GpuAdapter {
  info?: { vendor?: string; architecture?: string; description?: string };
  isFallbackAdapter?: boolean;
}

export async function detectCapabilities(): Promise<Capabilities> {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    gpu?: { requestAdapter(): Promise<GpuAdapter | null> };
  };
  let adapter: GpuAdapter | null = null;
  try {
    adapter = (await nav.gpu?.requestAdapter()) ?? null;
  } catch {
    // Treated as no WebGPU.
  }
  const info = adapter?.info;
  const isolated = globalThis.crossOriginIsolated === true;
  return {
    wasm: typeof WebAssembly === "object" && WebAssembly.validate(SIMD),
    webgpu: adapter !== null && !adapter.isFallbackAdapter,
    gpuName: info ? info.description || [info.vendor, info.architecture].filter(Boolean).join(" ") || null : null,
    // More threads than this stops helping these small models and makes the device sluggish.
    threads: isolated ? Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))) : 1,
    isolated,
    memoryGB: nav.deviceMemory ?? null,
    mobile: /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent),
  };
}

export function chooseBackend(preference: BackendPreference, model: ModelInfo, caps: Capabilities): Backend {
  if (!model.backends.includes("webgpu") || !caps.webgpu || preference === "wasm") return "wasm";
  if (preference === "webgpu") return "webgpu";
  // Automatic: the GPU version is a 326 MB download against 92 MB. On integrated Intel graphics it
  // measured no faster than WASM, so it is only worth it on other GPUs with enough memory.
  const integrated = /intel/i.test(caps.gpuName ?? "intel");
  return integrated || caps.mobile || (caps.memoryGB !== null && caps.memoryGB < 8) ? "wasm" : "webgpu";
}
