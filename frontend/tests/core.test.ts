import { describe, expect, it } from "vitest";
import { concat, silence, toInt16, trimSilence, wavBlob, waveformPeaks } from "../src/services/audio";
import { chunkText, splitToFit } from "../src/services/chunker";
import { normalizeText } from "../src/engines/phonemize";
import { defaultVoice, isUsable } from "../src/services/voices";
import type { VoiceLibrary } from "../src/types";
import library from "../public/voices/voices.json";

const squash = (s: string) => s.replace(/\s+/g, "");

describe("shared voices", () => {
  it("uses the default voice, and the fallback when the default is unavailable", () => {
    const shared = structuredClone(library) as unknown as VoiceLibrary;
    expect(defaultVoice(shared).voice_id).toBe("sarah");
    const sarah = shared.voices.find((v) => v.voice_id === "sarah")!;
    for (const state of ["awaiting-reference", "disabled"] as const) {
      sarah.availability = state;
      expect(isUsable(sarah)).toBe(false);
      expect(defaultVoice(shared).voice_id).toBe(shared.fallback_voice_id);
    }
  });
});

describe("chunkText", () => {
  const prose =
    "Dr. Smith arrived at 9:30. She said: \"Is this on?\" Nobody answered! Then, after a pause, which was long; the meeting began…\n\nSecond paragraph here. " +
    "word ".repeat(200) +
    "end.\nLast line without a full stop";

  it("keeps every character at any chunk size", () => {
    for (const max of [1, 5, 20, 80, 300, 5000]) {
      const joined = chunkText(prose, max).map((c) => c.text).join("");
      // Symbol-only chunks are dropped, which only happens at tiny sizes.
      if (max >= 20) expect(squash(joined)).toBe(squash(prose));
      else expect(joined.replace(/[^\p{L}\p{N}]/gu, "")).toBe(prose.replace(/[^\p{L}\p{N}]/gu, ""));
    }
  });

  it("respects the limit", () => {
    for (const max of [5, 20, 80, 300]) {
      for (const c of chunkText(prose, max)) expect(c.text.length).toBeLessThanOrEqual(max);
    }
  });

  it("splits text with no spaces and never splits an emoji", () => {
    const text = "a".repeat(50) + "😀b".repeat(30);
    const chunks = chunkText(text, 7);
    expect(chunks.map((c) => c.text).join("")).toBe(text);
    for (const c of chunks) expect(c.text.isWellFormed()).toBe(true);
  });

  it("marks paragraph ends and does not split after abbreviations", () => {
    const chunks = chunkText("Dr. Smith is here. He waits.\n\nNext.", 25);
    expect(chunks.map((c) => [c.text, c.pause])).toEqual([
      ["Dr. Smith is here.", "sentence"],
      ["He waits.", "paragraph"],
      ["Next.", "paragraph"],
    ]);
  });

  it("returns nothing for blank or symbol-only text", () => {
    expect(chunkText("  \n\n ", 100)).toEqual([]);
    expect(chunkText("*** --- !!!", 100)).toEqual([]);
  });
});

describe("splitToFit", () => {
  it("divides until the engine limit is met, without losing words", async () => {
    const text = "One two three, four five six seven. Eight nine ten! " + "x".repeat(90);
    const parts = await splitToFit(text, 10, (t) => t.length * 1.7);
    // At such a tiny limit a lone comma can become its own chunk and is dropped; words never are.
    const words = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "");
    expect(words(parts.map((p) => p.text).join(""))).toBe(words(text));
    for (const p of parts) expect(p.text.length * 1.7).toBeLessThanOrEqual(10);
  });
});

describe("audio", () => {
  it("trims silence but keeps a margin", () => {
    const tone = Float32Array.from({ length: 24000 }, (_, i) => Math.sin(i / 10) * 0.5);
    const out = trimSilence(concat([new Float32Array(24000), tone, new Float32Array(24000)]));
    expect(out.length / 24000).toBeGreaterThan(1.05);
    expect(out.length / 24000).toBeLessThan(1.12);
    expect(trimSilence(new Float32Array(24000)).length).toBe(0);
  });

  it("writes a valid WAV header", async () => {
    const pcm = toInt16(new Float32Array([0, 1, -1, 2]));
    expect([...pcm]).toEqual([0, 32767, -32768, 32767]);
    const view = new DataView(await wavBlob([pcm, pcm]).arrayBuffer());
    expect(view.byteLength).toBe(44 + 16);
    expect(view.getUint32(4, true)).toBe(36 + 16);
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint32(40, true)).toBe(16);
  });

  it("pauses longer after a paragraph and scales with speed", () => {
    expect(silence("paragraph").length).toBeGreaterThan(silence("sentence").length);
    expect(silence("sentence", 2).length).toBe(silence("sentence").length / 2);
  });

  it("computes normalised peaks", () => {
    const peaks = waveformPeaks([toInt16(new Float32Array(1000).fill(0.5))], 10);
    expect(peaks).toHaveLength(10);
    expect(Math.max(...peaks)).toBe(1);
  });
});

describe("normalizeText", () => {
  it("expands numbers, times and money", () => {
    expect(normalizeText("In 1995 at 3:05 it cost $12.50")).toBe("In 19 95 at 3 oh 5 it cost 12 dollars and 50 cents");
  });
});
