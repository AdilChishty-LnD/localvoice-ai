import type * as Ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import wasmLoaderUrl from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import gpuUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import gpuLoaderUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import type { Backend } from "../types";

export type OrtModule = typeof Ort;

/** Load ONNX Runtime Web from this site (never a CDN). The larger WebGPU build loads only when used. */
export async function loadOrt(backend: Backend, threads: number): Promise<OrtModule> {
  const ort: OrtModule =
    backend === "webgpu" ? await import("onnxruntime-web/webgpu") : await import("onnxruntime-web/wasm");
  ort.env.wasm.wasmPaths =
    backend === "webgpu" ? { wasm: gpuUrl, mjs: gpuLoaderUrl } : { wasm: wasmUrl, mjs: wasmLoaderUrl };
  ort.env.wasm.numThreads = threads;
  ort.env.logLevel = "error";
  return ort;
}
