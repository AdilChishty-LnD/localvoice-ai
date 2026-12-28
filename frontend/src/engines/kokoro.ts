import type { InferenceSession } from "onnxruntime-web/wasm";
import { kokoroFiles, kokoroVoiceFile } from "../config/models";
import { concat, silence, trimSilence } from "../services/audio";
import { splitToFit } from "../services/chunker";
import type { Backend } from "../types";
import { loadAsset, loadAssets } from "./assets";
import type { Engine, EngineContext, SpeakRequest } from "./engine";
import { loadOrt, type OrtModule } from "./ort";
import { phonemize } from "./phonemize";

/** The model has 512 positions, two of which are the start and end markers. */
const MAX_TOKENS = 510;
const STYLE_SIZE = 256;

export class KokoroEngine implements Engine {
  private voices = new Map<string, Float32Array>();

  private constructor(
    private ort: OrtModule,
    private session: InferenceSession,
    private vocab: Record<string, number>,
  ) {}

  static async load(backend: Backend, threads: number, ctx: EngineContext): Promise<KokoroEngine> {
    const [ort, files] = await Promise.all([
      loadOrt(backend, threads),
      loadAssets(kokoroFiles(backend), ctx.onDownload),
    ]);
    ctx.onInit();
    const vocab = JSON.parse(new TextDecoder().decode(files.tokenizer)).model.vocab as Record<string, number>;
    const session = await ort.InferenceSession.create(files.model, { executionProviders: [backend] });
    return new KokoroEngine(ort, session, vocab);
  }

  private tokens(phonemes: string): number[] {
    return Array.from(phonemes, (c) => this.vocab[c]).filter((id) => id !== undefined);
  }

  private async style(voice: string): Promise<Float32Array> {
    let data = this.voices.get(voice);
    if (!data) {
      data = new Float32Array((await loadAsset(kokoroVoiceFile(voice))).buffer);
      this.voices.set(voice, data);
    }
    return data;
  }

  async speak({ text, voice, options, onAudio, checkCancelled }: SpeakRequest): Promise<Float32Array> {
    if (!voice.engineVoice) throw new Error("This voice does not work with the Kokoro model.");
    const language = voice.engineVoice.startsWith("b") ? "en-gb" : "en-us";
    const encode = async (t: string) => this.tokens(await phonemize(t, language));
    const style = await this.style(voice.engineVoice);
    const chunks = await splitToFit(text, MAX_TOKENS, async (t) => (await encode(t)).length);
    const parts: Float32Array[] = [];
    for (const [i, chunk] of chunks.entries()) {
      await checkCancelled();
      const ids = await encode(chunk.text);
      if (!ids.length) throw new Error("Kokoro can only read English text. This part has nothing it can pronounce.");
      const { Tensor } = this.ort;
      const offset = Math.min(ids.length, style.length / STYLE_SIZE - 1) * STYLE_SIZE;
      const result = await this.session.run({
        input_ids: new Tensor("int64", BigInt64Array.from([0, ...ids, 0], BigInt), [1, ids.length + 2]),
        style: new Tensor("float32", style.slice(offset, offset + STYLE_SIZE), [1, STYLE_SIZE]),
        speed: new Tensor("float32", new Float32Array([options.speed]), [1]),
      });
      const audio = trimSilence((await result.waveform.getData()) as Float32Array);
      parts.push(audio);
      onAudio(audio.length);
      if (i < chunks.length - 1) parts.push(silence(chunk.pause, options.speed));
    }
    return concat(parts);
  }
}
