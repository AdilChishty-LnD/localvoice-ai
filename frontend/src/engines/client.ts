import type { Backend, EngineVoice, GenerateOptions, ModelId, WorkerEvent, WorkerRequest } from "../types";
import { CancelledError } from "./engine";

type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;

interface Pending {
  resolve: (samples?: Float32Array) => void;
  reject: (error: Error) => void;
  onEvent?: (event: WorkerEvent) => void;
}

/**
 * One loaded model in its own worker. Closing it frees all of the model's memory,
 * which WebAssembly cannot do while the worker is alive.
 */
export class EngineClient {
  private worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  private pending = new Map<number, Pending>();
  private nextId = 0;
  closed = false;

  constructor(readonly key: string) {
    this.worker.onmessage = (e: MessageEvent<WorkerEvent>) => {
      const event = e.data;
      const request = this.pending.get(event.id);
      if (!request) return;
      if (event.type === "done") {
        this.pending.delete(event.id);
        request.resolve(event.samples);
      } else if (event.type === "error") {
        this.pending.delete(event.id);
        request.reject(event.cancelled ? new CancelledError() : new Error(event.message));
      } else request.onEvent?.(event);
    };
    this.worker.onerror = (e) => {
      e.preventDefault();
      this.close(new Error("The speech engine stopped unexpectedly. This device may be low on memory."));
    };
  }

  private call(request: WithoutId<WorkerRequest>, onEvent?: Pending["onEvent"]) {
    if (this.closed) return Promise.reject(new Error("The speech engine is not running."));
    const id = this.nextId++;
    return new Promise<Float32Array | undefined>((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onEvent });
      this.worker.postMessage({ ...request, id });
    });
  }

  load(modelId: ModelId, variant: string, backend: Backend, threads: number, onEvent: Pending["onEvent"]) {
    return this.call({ op: "load", modelId, variant, backend, threads }, onEvent);
  }

  async generate(text: string, voice: EngineVoice, options: GenerateOptions, onSeconds: (s: number) => void) {
    const samples = await this.call({ op: "generate", text, voice, options }, (e) => {
      if (e.type === "audio") onSeconds(e.seconds);
    });
    return samples!;
  }

  cancel() {
    if (!this.closed) this.worker.postMessage({ op: "cancel", id: this.nextId - 1 } satisfies WorkerRequest);
  }

  close(reason: Error = new CancelledError()) {
    this.closed = true;
    this.worker.terminate();
    for (const p of this.pending.values()) p.reject(reason);
    this.pending.clear();
  }
}
