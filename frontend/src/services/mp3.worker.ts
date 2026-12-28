/// <reference lib="webworker" />
import { Mp3Encoder } from "@breezystack/lamejs";

declare const self: DedicatedWorkerGlobalScope;

self.onmessage = async (event: MessageEvent<{ wav: Blob; kbps: number }>) => {
  const { wav, kbps } = event.data;
  const rate = new DataView(await wav.slice(24, 28).arrayBuffer()).getUint32(0, true);
  const encoder = new Mp3Encoder(1, rate, kbps);
  const out: BlobPart[] = [];
  // Read the file in pieces, so an hour of audio never sits in memory at once.
  const step = 1152 * 2 * 500;
  for (let at = 44; at < wav.size; at += step) {
    const pcm = new Int16Array(await wav.slice(at, Math.min(wav.size, at + step)).arrayBuffer());
    for (let i = 0; i < pcm.length; i += 1152) {
      const frame = encoder.encodeBuffer(pcm.subarray(i, i + 1152));
      if (frame.length) out.push(new Uint8Array(frame));
    }
  }
  const tail = encoder.flush();
  if (tail.length) out.push(new Uint8Array(tail));
  self.postMessage(new Blob(out, { type: "audio/mpeg" }));
};
