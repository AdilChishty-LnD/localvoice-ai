import type { Pause } from "./chunker";

export const SAMPLE_RATE = 24000;

const PAUSE_SECONDS: Record<Pause, number> = { paragraph: 0.5, sentence: 0.22, clause: 0.1, word: 0.02 };

/** Remove the silence a model adds around a chunk, keeping a short margin so words are not clipped. */
export function trimSilence(samples: Float32Array, rate = SAMPLE_RATE): Float32Array {
  const frame = Math.round(rate * 0.01);
  const frames = Math.floor(samples.length / frame);
  if (frames < 3) return samples;
  const level = (f: number) => {
    let sum = 0;
    for (let i = f * frame; i < (f + 1) * frame; i++) sum += samples[i] * samples[i];
    return Math.sqrt(sum / frame);
  };
  const threshold = 0.004;
  let start = 0;
  while (start < frames && level(start) < threshold) start++;
  if (start === frames) return samples.subarray(0, 0);
  let end = frames - 1;
  while (end > start && level(end) < threshold) end--;
  const from = Math.max(0, start * frame - Math.round(rate * 0.03));
  const to = Math.min(samples.length, (end + 1) * frame + Math.round(rate * 0.06));
  return samples.subarray(from, to);
}

export function silence(pause: Pause, speed = 1): Float32Array {
  return new Float32Array(Math.round((PAUSE_SECONDS[pause] / speed) * SAMPLE_RATE));
}

export function concat(parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/** 16-bit samples need half the memory of floats, which matters for long recordings. */
export function toInt16(samples: Float32Array): Int16Array<ArrayBuffer> {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

export function wavBlob(parts: Int16Array<ArrayBuffer>[], rate = SAMPLE_RATE): Blob {
  const bytes = parts.reduce((n, p) => n + p.byteLength, 0);
  const view = new DataView(new ArrayBuffer(44));
  const ascii = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, bytes, true);
  // The Blob references the parts, so a long recording is never copied into one buffer.
  return new Blob([view.buffer, ...parts], { type: "audio/wav" });
}

export function waveformPeaks(parts: Int16Array[], buckets = 160): number[] {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const peaks = new Array<number>(buckets).fill(0);
  let index = 0;
  for (const part of parts) {
    for (let i = 0; i < part.length; i += 4) {
      const b = Math.min(buckets - 1, Math.floor(((index + i) / total) * buckets));
      const v = Math.abs(part[i]) / 32768;
      if (v > peaks[b]) peaks[b] = v;
    }
    index += part.length;
  }
  const max = Math.max(...peaks, 0.01);
  return peaks.map((p) => Math.round((p / max) * 1000) / 1000);
}

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const MIN_REFERENCE_SECONDS = 3;
export const MAX_REFERENCE_SECONDS = 20;

/** Decode any browser-supported audio to mono 24 kHz, and reject recordings that cannot work. */
export async function decodeReference(data: ArrayBuffer): Promise<{ audio: Float32Array; shortened: boolean }> {
  let decoded: AudioBuffer;
  try {
    decoded = await new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(data);
  } catch {
    throw new Error("This file could not be read as audio. Use a WAV, MP3, M4A, OGG or FLAC recording.");
  }
  const mono = new Float32Array(decoded.length);
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const channel = decoded.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i] / decoded.numberOfChannels;
  }
  let audio = trimSilence(mono);
  let peak = 0;
  for (const s of audio) peak = Math.max(peak, Math.abs(s));
  if (audio.length < MIN_REFERENCE_SECONDS * SAMPLE_RATE) {
    throw new Error(`The recording needs at least ${MIN_REFERENCE_SECONDS} seconds of speech. 10 to 20 seconds works best.`);
  }
  if (peak < 0.02) throw new Error("The recording is almost silent. Record it again, closer to the microphone.");
  const shortened = audio.length > MAX_REFERENCE_SECONDS * SAMPLE_RATE;
  if (shortened) audio = audio.subarray(0, MAX_REFERENCE_SECONDS * SAMPLE_RATE);
  return { audio: audio.slice(), shortened };
}
