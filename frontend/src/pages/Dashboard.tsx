import { AudioLines, Clock, Library } from "lucide-react";
import { EngineStatus } from "../components/EngineStatus";
import { backendName, clock, megabytes } from "../components/format";
import { useStudio } from "../hooks/useStudio";
import { studio } from "../services/studio";
import { isUsable } from "../services/voices";

export function Dashboard() {
  const { caps, library, history } = useStudio();
  const target = studio.target();
  const voices = library?.voices.filter(isUsable).length ?? 0;

  return (
    <>
      <h1 className="max-w-2xl text-3xl font-semibold tracking-tight md:text-4xl">Turn text into speech on your own device</h1>
      <p className="mt-3 max-w-prose text-soft">
        No account and no credits. After the voice model has downloaded once, your text never leaves this browser and the app
        works offline.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a href="#/speech" className="btn-primary">
          <AudioLines className="size-4" aria-hidden />
          Start generating
        </a>
        <a href="#/voices" className="btn min-h-11">
          <Library className="size-4" aria-hidden />
          Hear {voices || ""} shared voices
        </a>
      </div>

      <div className="mt-10 grid items-start gap-5 lg:grid-cols-2">
        <section className="grid gap-3">
          <h2 className="font-semibold">Voice model</h2>
          <EngineStatus />
        </section>
        <section className="grid gap-3">
          <h2 className="font-semibold">This device</h2>
          {caps && target && (
            <dl className="panel grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 p-4 text-sm [&_dt]:text-soft">
              <dt>Engine in use</dt>
              <dd>{backendName(target.backend)}</dd>
              <dt>WebGPU</dt>
              <dd>{caps.webgpu ? `Available${caps.gpuName ? ` (${caps.gpuName})` : ""}` : "Not available (not required)"}</dd>
              <dt>Processor threads</dt>
              <dd>{caps.isolated ? caps.threads : "1 (reload the page to enable more)"}</dd>
              <dt>Device memory</dt>
              <dd>{caps.memoryGB === null ? "Not reported by this browser" : `${caps.memoryGB} GB or more`}</dd>
              <dt>Model download</dt>
              <dd>{megabytes(target.size)}</dd>
              <dt>Working memory</dt>
              <dd>About {megabytes(target.model.memoryMB[target.backend] * 1e6)} (estimate)</dd>
            </dl>
          )}
        </section>
      </div>

      <section className="mt-10">
        <h2 className="mb-3 font-semibold">Recent recordings</h2>
        {history.length === 0 ? (
          <p className="panel p-4 text-sm text-soft">Recordings you make appear here. Only you can see them.</p>
        ) : (
          <ul className="panel divide-y divide-line">
            {history.slice(0, 4).map((h) => (
              <li key={h.id}>
                <a href="#/history" className="flex items-center gap-4 p-4 text-sm hover:bg-raised/50">
                  <Clock className="size-4 shrink-0 text-soft" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{h.text}</span>
                  <span className="shrink-0 text-soft tabular-nums">
                    {h.voiceName}, {clock(h.duration)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
