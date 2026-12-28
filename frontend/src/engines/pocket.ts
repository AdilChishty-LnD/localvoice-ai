/**
 * Pocket TTS (Kyutai) voice cloning with ONNX Runtime Web.
 * The inference sequence follows the KevinAHM/pocket-tts-web reference worker, Apache-2.0.
 */
import type { InferenceSession, Tensor } from "onnxruntime-web/wasm";
import { pocketFiles } from "../config/models";
import { concat, silence, trimSilence } from "../services/audio";
import { splitToFit } from "../services/chunker";
import type { EngineVoice, Quality } from "../types";
import { loadAssets } from "./assets";
import type { Engine, EngineContext, SpeakRequest } from "./engine";
import { loadOrt, type OrtModule } from "./ort";
import { SentencePiece } from "./sentencepiece";

interface StateEntry {
  input_name: string;
  output_name: string;
  dtype: "float32" | "int64" | "bool";
  fill: "nan" | "ones" | "zeros" | "empty";
  shape: number[];
}

interface Bundle {
  latent_dim: number;
  conditioning_dim: number;
  samples_per_frame: number;
  max_token_per_chunk: number;
  model_recommended_frames_after_eos: number | null;
  insert_bos_before_voice: boolean;
  remove_semicolons: boolean;
  pad_with_spaces_for_short_inputs: boolean;
  flow_lm_state_manifest: StateEntry[];
  mimi_state_manifest: StateEntry[];
}

type State = Record<string, Tensor>;
type Sessions = Record<"encoder" | "text" | "main" | "flow" | "decoder", InferenceSession>;

const FLOW_STEPS: Record<Quality, number> = { fast: 1, balanced: 2, high: 4 };
const TEMPERATURE = 0.7;
const EOS_THRESHOLD = -4;
/**
 * Now and then the model misses its stop signal and keeps talking. Normal speech needs well under
 * this many frames (12.5 a second), so going over means it lost its way and the part is retried.
 */
const maxFrames = (tokens: number) => Math.ceil((tokens / 3 + 2) * 12.5 * 1.3);
const DECODE_FRAMES = 12;
/** A conditioned voice takes about 50 MB, so only the most recent ones are kept. */
const KEPT_VOICES = 2;

function npyFloats(file: Uint8Array): Float32Array {
  const view = new DataView(file.buffer, file.byteOffset);
  const start = file[6] === 1 ? 10 + view.getUint16(8, true) : 12 + view.getUint32(8, true);
  return new Float32Array(file.slice(start).buffer);
}

function gaussian(): number {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
}

export class PocketEngine implements Engine {
  private voices = new Map<string, State>();

  private constructor(
    private ort: OrtModule,
    private s: Sessions,
    private bundle: Bundle,
    private tokenizer: SentencePiece,
    private bos: Float32Array,
  ) {}

  static async load(variant: string, threads: number, ctx: EngineContext): Promise<PocketEngine> {
    const [ort, files] = await Promise.all([
      loadOrt("wasm", threads),
      loadAssets(pocketFiles(variant), ctx.onDownload),
    ]);
    ctx.onInit();
    const open = (data: Uint8Array) => ort.InferenceSession.create(data, { executionProviders: ["wasm"] });
    // One at a time keeps peak memory low.
    const sessions = {
      encoder: await open(files.encoder),
      text: await open(files.text),
      main: await open(files.main),
      flow: await open(files.flow),
      decoder: await open(files.decoder),
    };
    return new PocketEngine(
      ort,
      sessions,
      JSON.parse(new TextDecoder().decode(files.bundle)) as Bundle,
      new SentencePiece(files.tokenizer),
      npyFloats(files.bos),
    );
  }

  private floats(data: Float32Array, dims: number[]): Tensor {
    return new this.ort.Tensor("float32", data, dims);
  }

  private initialState(manifest: StateEntry[]): State {
    const state: State = {};
    for (const { input_name, dtype, fill, shape } of manifest) {
      const size = shape.reduce((a, b) => a * b, 1);
      if (dtype === "int64") state[input_name] = new this.ort.Tensor("int64", new BigInt64Array(size), shape);
      else if (dtype === "bool") {
        state[input_name] = new this.ort.Tensor("bool", new Uint8Array(size).fill(fill === "ones" ? 1 : 0), shape);
      } else {
        const value = fill === "nan" ? NaN : fill === "ones" ? 1 : 0;
        state[input_name] = this.floats(new Float32Array(size).fill(value), shape);
      }
    }
    return state;
  }

  private static advance(state: State, result: InferenceSession.OnnxValueMapType, manifest: StateEntry[]) {
    for (const e of manifest) state[e.input_name] = result[e.output_name] as Tensor;
  }

  /** Encode the reference recording and prime the language model with it. */
  private async voiceState(voice: EngineVoice): Promise<State> {
    const known = this.voices.get(voice.key);
    if (known) return known;
    if (!voice.reference) throw new Error("This voice has no reference recording.");
    const encoded = await this.s.encoder.run({ audio: this.floats(voice.reference, [1, 1, voice.reference.length]) });
    const embedding = encoded[this.s.encoder.outputNames[0]].data as Float32Array;
    const width = this.bundle.conditioning_dim;
    const prompt = this.bundle.insert_bos_before_voice ? concat([this.bos, embedding]) : embedding;
    const state = this.initialState(this.bundle.flow_lm_state_manifest);
    const result = await this.s.main.run({
      sequence: this.floats(new Float32Array(0), [1, 0, this.bundle.latent_dim]),
      text_embeddings: this.floats(prompt, [1, prompt.length / width, width]),
      ...state,
    });
    PocketEngine.advance(state, result, this.bundle.flow_lm_state_manifest);
    if (this.voices.size >= KEPT_VOICES) this.voices.delete(this.voices.keys().next().value!);
    this.voices.set(voice.key, state);
    return state;
  }

  private prompt(text: string): { text: string; tail: number } {
    let t = text.replace(/\s+/g, " ").trim();
    if (this.bundle.remove_semicolons) t = t.replace(/;/g, ",");
    const words = t.split(" ").length;
    t = t[0].toUpperCase() + t.slice(1);
    if (/[\p{L}\p{N}]$/u.test(t)) t += ".";
    if (this.bundle.pad_with_spaces_for_short_inputs && words < 5) t = "        " + t;
    return { text: t, tail: this.bundle.model_recommended_frames_after_eos ?? (words <= 4 ? 5 : 3) };
  }

  async speak({ text, voice, options, onAudio, checkCancelled }: SpeakRequest): Promise<Float32Array> {
    const base = await this.voiceState(voice);
    const chunks = await splitToFit(
      text,
      this.bundle.max_token_per_chunk || 50,
      (t) => this.tokenizer.encode(this.prompt(t).text).length,
    );
    const parts: Float32Array[] = [];
    for (const [i, chunk] of chunks.entries()) {
      const audio = trimSilence(await this.speakChunk(chunk.text, base, options.quality, onAudio, checkCancelled));
      parts.push(audio);
      if (i < chunks.length - 1) parts.push(silence(chunk.pause));
    }
    return concat(parts);
  }

  private async speakChunk(
    text: string,
    base: State,
    quality: Quality,
    onAudio: SpeakRequest["onAudio"],
    checkCancelled: SpeakRequest["checkCancelled"],
  ): Promise<Float32Array> {
    const { latent_dim: dim, conditioning_dim: width } = this.bundle;
    const { text: prompt, tail } = this.prompt(text);
    const ids = this.tokenizer.encode(prompt);
    const embedded = await this.s.text.run({
      token_ids: new this.ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
    });
    const textEmbedding = embedded[this.s.text.outputNames[0]].data as Float32Array;

    const state = { ...base };
    const flowManifest = this.bundle.flow_lm_state_manifest;
    PocketEngine.advance(
      state,
      await this.s.main.run({
        sequence: this.floats(new Float32Array(0), [1, 0, dim]),
        text_embeddings: this.floats(textEmbedding, [1, textEmbedding.length / width, width]),
        ...state,
      }),
      flowManifest,
    );

    const decoderState = this.initialState(this.bundle.mimi_state_manifest);
    const noText = this.floats(new Float32Array(0), [1, 0, width]);
    const steps = FLOW_STEPS[quality];
    const audio: Float32Array[] = [];
    let pending: Float32Array[] = [];
    let latent = new Float32Array(dim).fill(NaN);
    let stopAt = Infinity;

    const limit = maxFrames(ids.length);
    for (let frame = 0; frame < limit; frame++) {
      if (frame % 4 === 0) await checkCancelled();
      const out = await this.s.main.run({
        sequence: this.floats(latent, [1, 1, dim]),
        text_embeddings: noText,
        ...state,
      });
      PocketEngine.advance(state, out, flowManifest);
      if (stopAt === Infinity && (out.eos_logit.data as Float32Array)[0] > EOS_THRESHOLD) stopAt = frame + tail;

      const x = Float32Array.from({ length: dim }, () => gaussian() * Math.sqrt(TEMPERATURE));
      for (let k = 0; k < steps; k++) {
        const flow = await this.s.flow.run({
          c: out.conditioning,
          s: this.floats(new Float32Array([k / steps]), [1, 1]),
          t: this.floats(new Float32Array([(k + 1) / steps]), [1, 1]),
          x: this.floats(x.slice(), [1, dim]),
        });
        const direction = flow.flow_dir.data as Float32Array;
        for (let i = 0; i < dim; i++) x[i] += direction[i] / steps;
      }
      latent = x;
      pending.push(x);

      const finished = frame >= stopAt;
      if (finished || pending.length === DECODE_FRAMES) {
        const decoded = await this.s.decoder.run({
          latent: this.floats(concat(pending), [1, pending.length, dim]),
          ...decoderState,
        });
        PocketEngine.advance(decoderState, decoded, this.bundle.mimi_state_manifest);
        const samples = (decoded[this.s.decoder.outputNames[0]].data as Float32Array).slice();
        audio.push(samples);
        onAudio(samples.length);
        pending = [];
      }
      if (finished) return concat(audio);
    }
    throw new Error("The voice model did not finish this sentence.");
  }
}
