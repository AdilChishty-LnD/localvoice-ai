import { CircleAlert, CircleCheck, Download, LoaderCircle } from "lucide-react";
import { useStudio } from "../hooks/useStudio";
import { studio } from "../services/studio";
import { backendName, megabytes } from "./format";

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      className="h-1.5 overflow-hidden rounded-full bg-raised"
    >
      <div
        className="h-full rounded-full bg-linear-to-r from-violet to-blue transition-[width] duration-200"
        style={{ width: `${Math.min(100, value * 100)}%` }}
      />
    </div>
  );
}

/** Model download and loading state for the selected voice. */
export function EngineStatus({ compact = false }: { compact?: boolean }) {
  const { engine, cached, caps, settings } = useStudio();
  const target = studio.target();
  if (!target || !caps) return null;
  const mine = engine.key === target.key ? engine : null;
  const box = compact ? "rounded-xl bg-panel p-3 text-xs" : "panel p-4 text-sm";

  if (settings.mode === "cloud") {
    return compact ? <div className={`${box} text-soft`}>Cloud mode: speech is made in your Colab notebook.</div> : null;
  }

  if (mine?.status === "ready") {
    return (
      <div className={box} data-testid={compact ? undefined : "engine-ready"}>
        <p className="flex items-center gap-2 font-medium">
          <CircleCheck className="size-4 shrink-0 text-good" aria-hidden />
          {target.model.name} is ready
        </p>
        <p className="mt-1 text-soft">
          {backendName(target.backend)}
          {target.backend === "wasm" && `, ${caps.threads} ${caps.threads === 1 ? "thread" : "threads"}`}
        </p>
      </div>
    );
  }

  if (mine?.status === "downloading" || mine?.status === "starting") {
    const starting = mine.status === "starting";
    return (
      <div className={box}>
        <p className="flex items-center gap-2 font-medium">
          <LoaderCircle className="size-4 shrink-0 animate-spin text-violet" aria-hidden />
          {starting ? "Starting the model" : cached ? "Reading the saved model" : "Downloading the model"}
        </p>
        <p className="my-1.5 text-soft tabular-nums">
          {starting ? "Almost there" : `${megabytes(mine.loaded)} of ${megabytes(mine.total)}`}
        </p>
        <ProgressBar value={starting ? 1 : mine.loaded / (mine.total || 1)} label="Model loading" />
      </div>
    );
  }

  if (mine?.status === "error") {
    return (
      <div className={box} role="alert">
        <p className="flex items-center gap-2 font-medium">
          <CircleAlert className="size-4 shrink-0 text-bad" aria-hidden />
          The model did not load
        </p>
        <p className="mt-1 text-soft">{mine.error}</p>
        <button className="btn mt-3" onClick={studio.prepare}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className={box}>
      <p className="font-medium">{target.model.name} is not loaded</p>
      <p className="mt-1 text-soft">
        {cached
          ? "It is saved on this device and will load without a download."
          : `One ${megabytes(target.size)} download, then it stays on this device.`}
      </p>
      <button className="btn mt-3" onClick={studio.prepare}>
        <Download className="size-4" aria-hidden />
        {cached ? "Load model" : "Download model"}
      </button>
    </div>
  );
}
