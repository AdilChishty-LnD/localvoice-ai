export type Backend = "wasm" | "webgpu";
export type BackendPreference = "auto" | Backend;
export type ModelId = "kokoro-82m" | "pocket-tts";
export type Quality = "fast" | "balanced" | "high";

/** One entry of public/voices/voices.json. */
export interface VoiceProfile {
  voice_id: string;
  display_name: string;
  description: string;
  model_id: ModelId;
  model_version: string;
  engine_voice: string | null;
  reference_audio: string | null;
  preview_audio: string | null;
  language: string;
  voice_type: "built-in" | "cloned";
  availability: "available" | "awaiting-reference" | "disabled";
  license: string | null;
  source: string | null;
  consent: string | null;
  external_reference?: { provider: string; voice_id: string; note: string };
}

export interface VoiceLibrary {
  schema_version: number;
  default_voice_id: string;
  fallback_voice_id: string;
  voices: VoiceProfile[];
}

/** A voice the visitor cloned for themselves. Lives only in their browser. */
export interface PrivateVoice {
  id: string;
  name: string;
  createdAt: number;
  /** Mono 24 kHz samples. */
  audio: Float32Array;
}

export interface HistoryItem {
  id: string;
  createdAt: number;
  text: string;
  voiceName: string;
  engine: string;
  duration: number;
  peaks: number[];
  wav: Blob;
}

/** What the worker needs to speak with a given voice. */
export interface EngineVoice {
  key: string;
  engineVoice?: string;
  reference?: Float32Array;
}

export interface GenerateOptions {
  speed: number;
  quality: Quality;
}

export type WorkerRequest =
  | { id: number; op: "load"; modelId: ModelId; variant: string; backend: Backend; threads: number }
  | { id: number; op: "generate"; text: string; voice: EngineVoice; options: GenerateOptions }
  | { id: number; op: "cancel" };

export type WorkerEvent =
  | { id: number; type: "download"; loaded: number; total: number }
  | { id: number; type: "init" }
  | { id: number; type: "audio"; seconds: number }
  | { id: number; type: "done"; samples?: Float32Array }
  | { id: number; type: "error"; message: string; cancelled?: boolean };
