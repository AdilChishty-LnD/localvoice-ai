import { MODELS, downloadSize, modelFiles } from "../config/models";
import { areCached } from "../engines/assets";
import { EngineClient } from "../engines/client";
import { CancelledError } from "../engines/engine";
import { db } from "../storage/db";
import { readSettings, writeSettings, type Settings } from "../storage/settings";
import type { Backend, HistoryItem, PrivateVoice, VoiceLibrary } from "../types";
import { SAMPLE_RATE, silence, toInt16, waveformPeaks, wavBlob } from "./audio";
import { chooseBackend, detectCapabilities, type Capabilities } from "./capabilities";
import { chunkText, type TextChunk } from "./chunker";
import {
  defaultVoice,
  fetchLibrary,
  isUsable,
  toEngineVoice,
  voiceId,
  voiceModel,
  voiceName,
  type SelectableVoice,
} from "./voices";

export interface EngineState {
  status: "idle" | "downloading" | "starting" | "ready" | "error";
  key: string | null;
  backend: Backend | null;
  loaded: number;
  total: number;
  error: string | null;
}

export type ChunkStatus = "waiting" | "working" | "done" | "failed";

export interface JobState {
  status: "idle" | "running" | "incomplete" | "stopped" | "done";
  chunks: { text: string; status: ChunkStatus; error?: string }[];
  /** Seconds of speech finished so far. */
  seconds: number;
  startedAt: number;
  elapsed: number;
  error: string | null;
}

export interface StudioState {
  settings: Settings;
  caps: Capabilities | null;
  library: VoiceLibrary | null;
  privateVoices: PrivateVoice[];
  history: HistoryItem[];
  engine: EngineState;
  /** Whether the files for the selected voice are already on this device. */
  cached: boolean;
  job: JobState;
  result: HistoryItem | null;
  notice: string | null;
  fatal: string | null;
  text: string;
}

const IDLE_ENGINE: EngineState = { status: "idle", key: null, backend: null, loaded: 0, total: 0, error: null };
const IDLE_JOB: JobState = { status: "idle", chunks: [], seconds: 0, startedAt: 0, elapsed: 0, error: null };
const TRIES_PER_CHUNK = 3;

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Audio for the current job. Kept outside the UI state because it can be large. */
interface JobData {
  voice: SelectableVoice;
  settings: Settings;
  text: string;
  chunks: TextChunk[];
  audio: (Int16Array<ArrayBuffer> | null)[];
}

class Studio {
  private state: StudioState = {
    settings: readSettings(),
    caps: null,
    library: null,
    privateVoices: [],
    history: [],
    engine: IDLE_ENGINE,
    cached: false,
    job: IDLE_JOB,
    result: null,
    notice: null,
    fatal: null,
    text: "",
  };
  private listeners = new Set<() => void>();
  private client: EngineClient | null = null;
  private loading: Promise<EngineClient> | null = null;
  private job: JobData | null = null;
  private stopRequested = false;
  /** Set when WebGPU fails on this device, so it is not tried again during this visit. */
  private gpuFailed = false;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  get = () => this.state;
  private set(patch: Partial<StudioState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }
  private setJob = (patch: Partial<JobState>) => this.set({ job: { ...this.state.job, ...patch } });
  private setEngine = (patch: Partial<EngineState>) => this.set({ engine: { ...this.state.engine, ...patch } });

  async start() {
    try {
      const [caps, library] = await Promise.all([detectCapabilities(), fetchLibrary()]);
      this.set({ caps, library });
      if (!caps.wasm) {
        this.set({
          fatal:
            "This browser is missing WebAssembly SIMD, which the voice models need. Open this page in a current version of Chrome, Edge, Firefox or Safari.",
        });
        return;
      }
    } catch (error) {
      this.set({ fatal: message(error) });
      return;
    }
    try {
      const [history, privateVoices] = await Promise.all([db.all("history"), db.all("voices")]);
      this.set({
        history: history.sort((a, b) => b.createdAt - a.createdAt),
        privateVoices: privateVoices.sort((a, b) => b.createdAt - a.createdAt),
      });
    } catch {
      this.set({ notice: "This browser is blocking local storage, so history will not be kept after you close the page." });
    }
    await this.refreshCached();
    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (this.state.settings.autoLoad && this.state.settings.mode === "local" && !saveData) this.prepare();
  }

  // ---- Choices -------------------------------------------------------------

  setText = (text: string) => this.set({ text });
  dismissNotice = () => this.set({ notice: null });
  showResult = (result: HistoryItem | null) => this.set({ result });

  updateSettings = (patch: Partial<Settings>) => {
    const settings = { ...this.state.settings, ...patch };
    writeSettings(settings);
    this.set({ settings });
    void this.refreshCached().then(() => {
      // Switch models at once if that needs no download. Otherwise wait for the visitor to ask.
      const target = this.target();
      if (this.state.cached && target && target.key !== this.state.engine.key && this.state.job.status !== "running") {
        this.prepare();
      }
    });
  };

  selectedVoice(): SelectableVoice | null {
    const { library, privateVoices, settings } = this.state;
    if (!library) return null;
    const own = privateVoices.find((v) => v.id === settings.voiceId);
    if (own) return { kind: "private", voice: own };
    const shared = library.voices.find((v) => v.voice_id === settings.voiceId && isUsable(v));
    return { kind: "shared", profile: shared ?? defaultVoice(library) };
  }

  /** The model, language and backend that the current choices need. */
  target() {
    const voice = this.selectedVoice();
    const { caps, settings } = this.state;
    if (!voice || !caps) return null;
    const model = MODELS[voiceModel(voice)];
    const variant = model.clones ? settings.pocketLanguage : model.variants[0].id;
    const backend = this.gpuFailed ? "wasm" : chooseBackend(settings.backend, model, caps);
    return {
      model,
      variant: model.variants.some((v) => v.id === variant) ? variant : model.variants[0].id,
      backend,
      key: `${model.id}/${variant}/${backend}`,
      size: downloadSize(model.id, variant, backend),
    };
  }

  private async refreshCached() {
    const t = this.target();
    if (t) this.set({ cached: await areCached(modelFiles(t.model.id, t.variant, t.backend)) });
  }

  // ---- Model ---------------------------------------------------------------

  /** Load the selected model, reporting problems in the engine state. */
  prepare = () => {
    this.ensureEngine().catch(() => {});
  };

  private ensureEngine(): Promise<EngineClient> {
    const target = this.target();
    if (!target) return Promise.reject(new Error("The app is still starting."));
    if (this.client && !this.client.closed && this.client.key === target.key) {
      return this.loading ?? Promise.resolve(this.client);
    }
    this.client?.close();
    const client = new EngineClient(target.key);
    this.client = client;
    this.set({
      engine: { ...IDLE_ENGINE, status: "downloading", key: target.key, backend: target.backend, total: target.size },
    });
    const current = () => this.client === client;
    this.loading = client
      .load(target.model.id, target.variant, target.backend, this.state.caps!.threads, (event) => {
        if (!current()) return;
        if (event.type === "download") this.setEngine({ loaded: event.loaded, total: event.total });
        if (event.type === "init") this.setEngine({ status: "starting" });
      })
      .then(async () => {
        if (current()) {
          this.setEngine({ status: "ready" });
          void navigator.storage?.persist?.();
          await this.refreshCached();
        }
        return client;
      })
      .catch((error: unknown) => {
        if (!current()) throw new CancelledError();
        client.close();
        if (target.backend === "webgpu" && navigator.onLine) return this.leaveGpu(message(error));
        this.setEngine({ status: "error", error: message(error) });
        throw error;
      })
      .finally(() => {
        if (current()) this.loading = null;
      });
    return this.loading;
  }

  private leaveGpu(reason: string): Promise<EngineClient> {
    console.warn("WebGPU failed, using WASM instead:", reason);
    this.gpuFailed = true;
    this.set({ notice: "Your graphics processor could not run this model, so the app switched to the main processor." });
    this.loading = null;
    return this.ensureEngine();
  }

  // ---- Generation ----------------------------------------------------------

  generate = async () => {
    const voice = this.selectedVoice();
    if (!voice || this.state.job.status === "running") return;
    const { settings, text } = this.state;
    const chunks = chunkText(text, settings.chunkSize);
    if (!chunks.length) {
      this.set({ job: { ...IDLE_JOB, status: "stopped", error: "Enter some text with words or numbers to read." } });
      return;
    }
    this.job = { voice, settings, text, chunks, audio: chunks.map(() => null) };
    this.set({
      result: null,
      job: { ...IDLE_JOB, chunks: chunks.map((c) => ({ text: c.text, status: "waiting" })) },
    });
    await this.runJob();
  };

  /** Run again only the parts that have no audio yet. */
  resume = async () => {
    if (!this.job || this.state.job.status === "running") return;
    await this.runJob();
  };

  stop = () => {
    const client = this.client;
    this.stopRequested = true;
    client?.cancel();
    // Kokoro cannot be interrupted inside a part. If it is still busy, end its worker and load it
    // again from the device, which takes a second or two.
    setTimeout(() => {
      if (!this.stopRequested || this.state.job.status !== "running" || this.client !== client) return;
      client?.close();
      this.set({ engine: IDLE_ENGINE });
      this.prepare();
    }, 2000);
  };

  private setChunk(index: number, status: ChunkStatus, error?: string) {
    const chunks = this.state.job.chunks.slice();
    chunks[index] = { ...chunks[index], status, error };
    this.setJob({ chunks });
  }

  private async runJob() {
    const job = this.job!;
    this.stopRequested = false;
    const before = this.state.job.elapsed;
    const started = performance.now();
    const doneSeconds = () => job.audio.reduce((n, a) => n + (a?.length ?? 0), 0) / SAMPLE_RATE;
    const elapsed = () => before + (performance.now() - started) / 1000;
    this.setJob({ status: "running", error: null, startedAt: Date.now() });
    try {
      const voice = await toEngineVoice(job.voice);
      for (const [i, chunk] of job.chunks.entries()) {
        if (job.audio[i]) continue;
        this.setChunk(i, "working");
        for (let attempt = 1; ; attempt++) {
          if (this.stopRequested) throw new CancelledError();
          const base = doneSeconds();
          try {
            const client = await this.ensureEngine();
            const samples = await client.generate(chunk.text, voice, job.settings, (s) =>
              this.setJob({ seconds: base + s, elapsed: elapsed() }),
            );
            job.audio[i] = toInt16(samples);
            this.setChunk(i, "done");
            this.setJob({ seconds: doneSeconds(), elapsed: elapsed() });
            break;
          } catch (error) {
            if (error instanceof CancelledError) throw error;
            // No model means no part can succeed, so stop here and keep what is finished.
            if (this.state.engine.status === "error") throw error;
            if (this.state.engine.backend === "webgpu" && attempt === 2) {
              this.client?.close();
              await this.leaveGpu(message(error));
            }
            if (attempt >= TRIES_PER_CHUNK) {
              this.setChunk(i, "failed", message(error));
              break;
            }
          }
        }
      }
    } catch (error) {
      this.setJob({
        chunks: this.state.job.chunks.map((c) => (c.status === "working" ? { ...c, status: "waiting" } : c)),
        status: "stopped",
        seconds: doneSeconds(),
        elapsed: elapsed(),
        error: error instanceof CancelledError ? null : message(error),
      });
      return;
    }
    if (job.audio.some((a) => !a)) {
      this.setJob({ status: "incomplete", elapsed: elapsed() });
      return;
    }
    await this.finishJob(job);
    this.setJob({ status: "done", elapsed: elapsed() });
  }

  private async finishJob(job: JobData) {
    const speed = MODELS[voiceModel(job.voice)].supportsSpeed ? job.settings.speed : 1;
    const parts = job.audio.flatMap((audio, i) =>
      i < job.audio.length - 1 ? [audio!, toInt16(silence(job.chunks[i].pause, speed))] : [audio!],
    );
    await this.addToHistory({
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      text: job.text.trim(),
      voiceName: voiceName(job.voice),
      engine: `${MODELS[voiceModel(job.voice)].name} · ${this.state.engine.backend === "webgpu" ? "WebGPU" : "WASM"}`,
      duration: parts.reduce((n, p) => n + p.length, 0) / SAMPLE_RATE,
      peaks: waveformPeaks(parts),
      wav: wavBlob(parts),
    });
    this.job = null;
  }

  private async addToHistory(item: HistoryItem) {
    this.set({ result: item, history: [item, ...this.state.history] });
    try {
      await db.put("history", item);
    } catch {
      this.set({ notice: "This recording could not be saved to history because browser storage is full or blocked. Download it now to keep it." });
    }
  }

  // ---- Personal data -------------------------------------------------------

  /** Bring a WAV made in the Colab notebook into the local history. */
  importWav = async (file: File) => {
    const head = new DataView(await file.slice(0, 44).arrayBuffer());
    const valid =
      head.byteLength === 44 && head.getUint32(0) === 0x52494646 && head.getUint16(22, true) === 1 && head.getUint16(34, true) === 16;
    if (!valid) throw new Error("Choose the WAV file that the notebook downloaded (mono, 16-bit).");
    const pcm = new Int16Array(await file.slice(44, 44 + ((file.size - 44) & ~1)).arrayBuffer());
    const rate = head.getUint32(24, true);
    await this.addToHistory({
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      text: file.name,
      voiceName: "Imported",
      engine: "Google Colab",
      duration: pcm.length / rate,
      peaks: waveformPeaks([pcm]),
      wav: wavBlob([pcm], rate),
    });
  };

  removeHistory = async (id: string) => {
    this.set({
      history: this.state.history.filter((h) => h.id !== id),
      result: this.state.result?.id === id ? null : this.state.result,
    });
    await db.remove("history", id).catch(() => {});
  };

  clearHistory = async () => {
    this.set({ history: [], result: null });
    await db.clear("history").catch(() => {});
  };

  addPrivateVoice = async (name: string, audio: Float32Array) => {
    const voice: PrivateVoice = { id: `private-${crypto.randomUUID()}`, name, createdAt: Date.now(), audio };
    this.set({ privateVoices: [voice, ...this.state.privateVoices] });
    this.updateSettings({ voiceId: voice.id });
    try {
      await db.put("voices", voice);
    } catch {
      this.set({ notice: "This voice works now, but browser storage is full or blocked, so it will be gone after you close the page." });
    }
  };

  removePrivateVoice = async (id: string) => {
    this.set({ privateVoices: this.state.privateVoices.filter((v) => v.id !== id) });
    if (this.state.settings.voiceId === id) this.updateSettings({ voiceId: null });
    await db.remove("voices", id).catch(() => {});
  };

  clearModels = async (cacheName: string) => {
    this.client?.close();
    this.client = null;
    this.loading = null;
    await caches.delete(cacheName);
    this.set({ engine: IDLE_ENGINE });
    await this.refreshCached();
  };
}

export const studio = new Studio();
export { voiceId };
