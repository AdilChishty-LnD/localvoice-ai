import { ClipboardPaste, Cloud, Laptop, RotateCcw, Sparkles, Square, X } from "lucide-react";
import { useState } from "react";
import { CloudMode } from "../components/CloudMode";
import { EngineStatus, ProgressBar } from "../components/EngineStatus";
import { clock } from "../components/format";
import { Player } from "../components/Player";
import { PreviewButton } from "../components/VoiceCard";
import { MODELS } from "../config/models";
import { useStudio } from "../hooks/useStudio";
import { chunkText } from "../services/chunker";
import { studio } from "../services/studio";
import { isUsable, previewUrl, voiceId, voiceModel } from "../services/voices";
import type { ModelId, Quality } from "../types";

const QUALITY: { id: Quality; label: string }[] = [
  { id: "fast", label: "Fast" },
  { id: "balanced", label: "Balanced (slower)" },
  { id: "high", label: "High (slowest)" },
];

function JobProgress() {
  const { job } = useStudio();
  if (job.status === "idle" || job.status === "done") {
    return null;
  }
  const done = job.chunks.filter((c) => c.status === "done").length;
  const failed = job.chunks.filter((c) => c.status === "failed");
  const running = job.status === "running";
  const heading = running
    ? `Generating part ${Math.min(done + failed.length + 1, job.chunks.length)} of ${job.chunks.length}`
    : job.status === "incomplete"
      ? `${failed.length} of ${job.chunks.length} parts could not be generated`
      : job.error
        ? "Generation stopped"
        : `Stopped after ${done} of ${job.chunks.length} parts`;
  return (
    <section className="panel p-4 text-sm" aria-live="polite" data-testid="job">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-medium">{heading}</p>
        {job.chunks.length > 0 && (
          <p className="text-soft tabular-nums">
            {clock(job.seconds)} of speech in {clock(job.elapsed)}
          </p>
        )}
      </div>
      {job.chunks.length > 0 && (
        <div className="mt-3">
          <ProgressBar value={done / job.chunks.length} label="Generation" />
        </div>
      )}
      {job.error && <p className="mt-3 text-bad">{job.error}</p>}
      {failed.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {failed.map((c, i) => (
            <li key={i} className="rounded-lg bg-raised p-3">
              <span className="line-clamp-1">{c.text}</span>
              <span className="text-bad">{c.error}</span>
            </li>
          ))}
        </ul>
      )}
      {!running && job.chunks.length > 0 && (
        <button className="btn mt-3" onClick={studio.resume}>
          <RotateCcw className="size-4" aria-hidden />
          {failed.length ? "Retry failed parts" : "Continue"}
        </button>
      )}
    </section>
  );
}

export function Speech() {
  const { text, settings, library, privateVoices, job, result } = useStudio();
  const [pasteError, setPasteError] = useState(false);
  const selected = studio.selectedVoice();
  const target = studio.target();
  if (!library || !selected || !target) return <p className="text-soft">Loading voices…</p>;

  const running = job.status === "running";
  const model = MODELS[voiceModel(selected)];
  const parts = text.trim() ? chunkText(text, settings.chunkSize).length : 0;
  const shared = library.voices.filter(isUsable);
  const pending = library.voices.filter((v) => v.availability === "awaiting-reference");
  const preview = selected.kind === "shared" ? previewUrl(selected.profile) : null;

  const paste = async () => {
    try {
      studio.setText(text + (await navigator.clipboard.readText()));
      setPasteError(false);
    } catch {
      setPasteError(true);
    }
  };

  const pickModel = (id: ModelId) => {
    const first = shared.find((v) => v.model_id === id);
    if (first) studio.updateSettings({ voiceId: first.voice_id });
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Text to Speech</h1>
        <div role="radiogroup" aria-label="Where speech is generated" className="flex rounded-xl border border-line bg-panel p-1">
          {(
            [
              ["local", "On this device", Laptop],
              ["cloud", "Google Colab", Cloud],
            ] as const
          ).map(([mode, label, Icon]) => (
            <button
              key={mode}
              role="radio"
              aria-checked={settings.mode === mode}
              onClick={() => studio.updateSettings({ mode })}
              className="flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium text-soft aria-checked:bg-raised aria-checked:text-ink"
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="grid gap-5">
          <section className="panel overflow-hidden focus-within:border-violet/60">
            <label htmlFor="script" className="sr-only">
              Text to read aloud
            </label>
            <textarea
              id="script"
              className="block min-h-72 w-full resize-y bg-transparent p-5 text-base leading-relaxed outline-none placeholder:text-soft/70"
              placeholder="Type or paste the text you want to hear."
              value={text}
              onChange={(e) => studio.setText(e.target.value)}
            />
            <div className="flex flex-wrap items-center gap-2 border-t border-line p-3">
              <button className="btn" onClick={paste}>
                <ClipboardPaste className="size-4" aria-hidden />
                Paste
              </button>
              <button className="btn" onClick={() => studio.setText("")} disabled={!text}>
                <X className="size-4" aria-hidden />
                Clear
              </button>
              <span className="px-2 text-sm text-soft tabular-nums">
                {text.length.toLocaleString()} characters
                {parts > 1 && `, ${parts} parts`}
              </span>
              {settings.mode === "local" &&
                (running ? (
                  <button className="btn ml-auto" onClick={studio.stop}>
                    <Square className="size-3.5 fill-current" aria-hidden />
                    Stop
                  </button>
                ) : (
                  <button className="btn-primary ml-auto" onClick={studio.generate} disabled={!text.trim()}>
                    <Sparkles className="size-4" aria-hidden />
                    Generate
                  </button>
                ))}
            </div>
            {pasteError && (
              <p role="status" className="px-4 pb-3 text-sm text-warn">
                The browser blocked reading the clipboard. Click in the text box and press Ctrl+V or Cmd+V.
              </p>
            )}
          </section>

          {settings.mode === "cloud" && <CloudMode />}
          {settings.mode === "local" && <JobProgress />}
          {result && <Player key={result.id} item={result} autoPlay />}
        </div>

        {settings.mode === "local" && (
          <aside className="grid gap-5">
            <section className="panel grid gap-4 p-4" aria-label="Voice and settings">
              <div className="grid gap-1.5 text-sm">
                <label htmlFor="voice" className="font-medium">
                  Voice
                </label>
                <select
                  id="voice"
                  className="field"
                  value={voiceId(selected)}
                  disabled={running}
                  onChange={(e) => studio.updateSettings({ voiceId: e.target.value })}
                >
                  {privateVoices.length > 0 && (
                    <optgroup label="Your private voices">
                      {privateVoices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Shared cloned voices">
                    {pending.map((v) => (
                      <option key={v.voice_id} disabled>
                        {v.display_name} (awaiting recording)
                      </option>
                    ))}
                    {shared
                      .filter((v) => v.voice_type === "cloned")
                      .map((v) => (
                        <option key={v.voice_id} value={v.voice_id}>
                          {v.display_name}
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="Built-in voices">
                    {shared
                      .filter((v) => v.voice_type === "built-in")
                      .map((v) => (
                        <option key={v.voice_id} value={v.voice_id}>
                          {v.display_name} ({v.language === "en-GB" ? "British" : "American"})
                        </option>
                      ))}
                  </optgroup>
                </select>
                {selected.kind === "shared" && <p className="text-soft">{selected.profile.description}</p>}
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  {preview && <PreviewButton key={preview} source={() => preview} label="Preview" />}
                  <a href="#/voices" className="link text-sm">
                    Browse all voices
                  </a>
                </div>
              </div>

              <label className="grid gap-1.5 text-sm font-medium">
                Model
                <select
                  className="field font-normal"
                  value={model.id}
                  disabled={running}
                  onChange={(e) => pickModel(e.target.value as ModelId)}
                >
                  {Object.values(MODELS).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                      {m.clones ? " (voice cloning)" : ""}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1.5 text-sm font-medium">
                Language of the text
                <select
                  className="field font-normal"
                  value={target.variant}
                  disabled={running || model.variants.length === 1}
                  onChange={(e) => studio.updateSettings({ pocketLanguage: e.target.value })}
                >
                  {model.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>

              {model.supportsSpeed && (
                <label className="grid gap-1.5 text-sm font-medium">
                  <span className="flex justify-between">
                    Speed <span className="font-normal text-soft tabular-nums">{settings.speed.toFixed(2)}×</span>
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.05}
                    disabled={running}
                    value={settings.speed}
                    onChange={(e) => studio.updateSettings({ speed: Number(e.target.value) })}
                  />
                </label>
              )}

              {model.supportsQuality && (
                <label className="grid gap-1.5 text-sm font-medium">
                  Quality
                  <select
                    className="field font-normal"
                    value={settings.quality}
                    disabled={running}
                    onChange={(e) => studio.updateSettings({ quality: e.target.value as Quality })}
                  >
                    {QUALITY.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="grid gap-1.5 text-sm font-medium">
                Preferred download format
                <select
                  className="field font-normal"
                  value={settings.format}
                  onChange={(e) => studio.updateSettings({ format: e.target.value as "wav" | "mp3" })}
                >
                  <option value="wav">WAV (best quality)</option>
                  <option value="mp3">MP3 (smaller file)</option>
                </select>
              </label>
            </section>
            <EngineStatus />
          </aside>
        )}
      </div>
    </>
  );
}
