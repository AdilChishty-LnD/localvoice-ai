import type { EngineVoice, GenerateOptions } from "../types";

export interface EngineContext {
  onDownload: (loaded: number, total: number) => void;
  onInit: () => void;
}

export interface SpeakRequest {
  text: string;
  voice: EngineVoice;
  options: GenerateOptions;
  /** Called with the number of new samples as audio is produced. */
  onAudio: (samples: number) => void;
  /** Lets queued messages in, then throws CancelledError if the visitor pressed Stop. */
  checkCancelled: () => Promise<void>;
}

export interface Engine {
  speak(request: SpeakRequest): Promise<Float32Array>;
}

export class CancelledError extends Error {
  constructor() {
    super("Stopped");
  }
}
