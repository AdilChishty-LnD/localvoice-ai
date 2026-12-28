import type { Backend, ModelId } from "../types";
import pinned from "./model-assets.json";

export interface AssetRef {
  url: string;
  size: number;
  sha256?: string;
}

interface PinnedRepo {
  repo: string;
  revision: string;
  files: Record<string, { size: number; sha256?: string }>;
}

/** Set VITE_MODEL_HOST to serve the same repo/revision/path layout from a mirror. */
const HOST = (import.meta.env.VITE_MODEL_HOST as string | undefined) || "https://huggingface.co";

function asset(source: PinnedRepo, path: string): AssetRef {
  const file = source.files[path];
  if (!file) throw new Error(`Model file is not pinned: ${path}`);
  return { url: `${HOST}/${source.repo}/resolve/${source.revision}/${path}`, ...file };
}

export interface ModelVariant {
  id: string;
  label: string;
}

export interface ModelInfo {
  id: ModelId;
  name: string;
  summary: string;
  license: string;
  url: string;
  backends: Backend[];
  variants: ModelVariant[];
  supportsSpeed: boolean;
  supportsQuality: boolean;
  clones: boolean;
  /** Rough working memory, shown to visitors as an estimate. */
  memoryMB: Record<Backend, number>;
}

export const MODELS: Record<ModelId, ModelInfo> = {
  "kokoro-82m": {
    id: "kokoro-82m",
    name: "Kokoro 82M",
    summary: "Built-in English voices. Clear, consistent narration.",
    license: "Apache-2.0",
    url: "https://huggingface.co/hexgrad/Kokoro-82M",
    backends: ["webgpu", "wasm"],
    variants: [{ id: "en", label: "English" }],
    supportsSpeed: true,
    supportsQuality: false,
    clones: false,
    memoryMB: { wasm: 700, webgpu: 1500 },
  },
  "pocket-tts": {
    id: "pocket-tts",
    name: "Pocket TTS",
    summary: "Clones a voice from a short recording. Runs on the processor.",
    license: "CC-BY-4.0",
    url: "https://huggingface.co/kyutai/pocket-tts",
    // The autoregressive loop runs tiny INT8 steps, which only the WASM backend supports.
    backends: ["wasm"],
    variants: [
      { id: "english_2026-04", label: "English" },
      { id: "german", label: "German" },
      { id: "spanish", label: "Spanish (experimental)" },
      { id: "italian", label: "Italian (experimental)" },
      { id: "portuguese", label: "Portuguese (experimental)" },
    ],
    supportsSpeed: false,
    supportsQuality: true,
    clones: true,
    memoryMB: { wasm: 900, webgpu: 0 },
  },
};

export const kokoroFiles = (backend: Backend) => ({
  model: asset(pinned.kokoro, backend === "webgpu" ? "onnx/model.onnx" : "onnx/model_quantized.onnx"),
  tokenizer: asset(pinned.kokoro, "tokenizer.json"),
});

export const kokoroVoiceFile = (voice: string) => asset(pinned.kokoro, `voices/${voice}.bin`);

export const pocketFiles = (variant: string) => {
  const file = (name: string) => asset(pinned.pocket, `onnx/${variant}/${name}`);
  return {
    bundle: file("bundle.json"),
    tokenizer: file("tokenizer.model"),
    bos: file("bos_before_voice.npy"),
    encoder: file("mimi_encoder_int8.onnx"),
    text: file("text_conditioner_int8.onnx"),
    main: file("flow_lm_main_int8.onnx"),
    flow: file("flow_lm_flow_int8.onnx"),
    decoder: file("mimi_decoder_int8.onnx"),
  };
};

export function modelFiles(modelId: ModelId, variant: string, backend: Backend): AssetRef[] {
  return Object.values(modelId === "kokoro-82m" ? kokoroFiles(backend) : pocketFiles(variant));
}

export const downloadSize = (modelId: ModelId, variant: string, backend: Backend) =>
  modelFiles(modelId, variant, backend).reduce((sum, f) => sum + f.size, 0);
