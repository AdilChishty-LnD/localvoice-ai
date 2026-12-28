/// <reference lib="webworker" />
import { SAMPLE_RATE } from "../services/audio";
import type { WorkerEvent, WorkerRequest } from "../types";
import { CancelledError, type Engine } from "./engine";
import { KokoroEngine } from "./kokoro";
import { PocketEngine } from "./pocket";

declare const self: DedicatedWorkerGlobalScope;

let engine: Engine | null = null;
let cancelledUpTo = -1;

const send = (event: WorkerEvent, transfer: Transferable[] = []) => self.postMessage(event, transfer);

/** Yield to the event loop without the 4 ms clamp that nested setTimeout calls get. */
const channel = new MessageChannel();
const yieldToMessages = () =>
  new Promise<void>((resolve) => {
    channel.port1.onmessage = () => resolve();
    channel.port2.postMessage(null);
  });

/** Quiet or broken output counts as a failure, so it is retried and never saved as speech. */
function assertAudible(samples: Float32Array) {
  let peak = 0;
  for (const s of samples) {
    if (!Number.isFinite(s)) throw new Error("The model produced invalid audio on this device.");
    peak = Math.max(peak, Math.abs(s));
  }
  if (peak < 0.01) throw new Error("The model produced silence for this text.");
}

async function handle(msg: WorkerRequest) {
  const { id } = msg;
  if (msg.op === "cancel") {
    cancelledUpTo = id;
    return;
  }
  if (msg.op === "load") {
    const ctx = {
      onDownload: (loaded: number, total: number) => send({ id, type: "download", loaded, total }),
      onInit: () => send({ id, type: "init" }),
    };
    engine =
      msg.modelId === "kokoro-82m"
        ? await KokoroEngine.load(msg.backend, msg.threads, ctx)
        : await PocketEngine.load(msg.variant, msg.threads, ctx);
    send({ id, type: "done" });
    return;
  }
  if (!engine) throw new Error("The voice model is not loaded.");
  let samples = 0;
  const audio = await engine.speak({
    ...msg,
    onAudio: (n) => {
      samples += n;
      send({ id, type: "audio", seconds: samples / SAMPLE_RATE });
    },
    checkCancelled: async () => {
      await yieldToMessages();
      if (id <= cancelledUpTo) throw new CancelledError();
    },
  });
  assertAudible(audio);
  send({ id, type: "done", samples: audio }, [audio.buffer]);
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  handle(event.data).catch((error: unknown) => {
    send({
      id: event.data.id,
      type: "error",
      message: error instanceof Error ? error.message : String(error),
      cancelled: error instanceof CancelledError,
    });
  });
};
