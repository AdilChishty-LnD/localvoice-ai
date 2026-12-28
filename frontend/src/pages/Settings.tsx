import { useEffect, useState } from "react";
import { megabytes } from "../components/format";
import { MODEL_CACHE } from "../engines/assets";
import { useStudio } from "../hooks/useStudio";
import { studio } from "../services/studio";
import type { BackendPreference } from "../types";

function Row({ title, help, children }: { title: string; help: string; children: React.ReactNode }) {
  return (
    <label className="grid items-center gap-3 p-5 sm:grid-cols-[minmax(0,1fr)_15rem]">
      <span>
        <span className="font-medium">{title}</span>
        <span className="mt-1 block text-sm text-soft">{help}</span>
      </span>
      {children}
    </label>
  );
}

export function SettingsPage() {
  const { settings, caps, engine, job } = useStudio();
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const running = job.status === "running";

  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => setUsage({ used: e.usage ?? 0, quota: e.quota ?? 0 }));
  }, [engine.status]);

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <p className="mt-2 text-sm text-soft">These choices are saved in this browser and affect only you.</p>

      <div className="panel mt-6 divide-y divide-line">
        <Row
          title="Processing engine"
          help={`Automatic picks the graphics processor for Kokoro when that is likely to be faster. ${caps?.webgpu ? "WebGPU is available here." : "WebGPU is not available here."} Voice cloning always uses the main processor.`}
        >
          <select
            className="field"
            value={settings.backend}
            disabled={running}
            onChange={(e) => studio.updateSettings({ backend: e.target.value as BackendPreference })}
          >
            <option value="auto">Automatic</option>
            <option value="webgpu" disabled={!caps?.webgpu}>
              Graphics (WebGPU), 326 MB
            </option>
            <option value="wasm">Processor (WASM), 92 MB</option>
          </select>
        </Row>
        <Row title="Part length" help="Long text is generated in parts and joined. Shorter parts show progress sooner; longer parts can sound more connected.">
          <select
            className="field"
            value={settings.chunkSize}
            disabled={running}
            onChange={(e) => studio.updateSettings({ chunkSize: Number(e.target.value) })}
          >
            <option value={150}>Short (150 characters)</option>
            <option value={300}>Standard (300 characters)</option>
            <option value={500}>Long (500 characters)</option>
          </select>
        </Row>
        <Row title="MP3 quality" help="Higher values sound slightly better and make larger files.">
          <select
            className="field"
            value={settings.mp3Kbps}
            onChange={(e) => studio.updateSettings({ mp3Kbps: Number(e.target.value) })}
          >
            <option value={64}>64 kbps</option>
            <option value={128}>128 kbps</option>
            <option value={160}>160 kbps</option>
          </select>
        </Row>
        <Row title="Load the model when the site opens" help="Turn this off to save data. The model then loads when you press Generate.">
          <input
            type="checkbox"
            className="size-5 sm:justify-self-end"
            checked={settings.autoLoad}
            onChange={(e) => studio.updateSettings({ autoLoad: e.target.checked })}
          />
        </Row>
      </div>

      <section className="panel mt-6 p-5">
        <h2 className="font-medium">Storage on this device</h2>
        <p className="mt-1 text-sm text-soft">
          {usage ? `This site uses ${megabytes(usage.used)} of about ${megabytes(usage.quota)} the browser allows.` : "This browser does not report storage use."}
        </p>
        <button
          className="btn mt-4"
          disabled={running}
          onClick={() =>
            confirm("Delete the downloaded voice models? They download again the next time you need them.") &&
            void studio.clearModels(MODEL_CACHE)
          }
        >
          Delete downloaded models
        </button>
      </section>
    </>
  );
}
