import { Upload } from "lucide-react";
import { useRef, useState } from "react";
import { decodeReference, MAX_REFERENCE_SECONDS, MAX_UPLOAD_BYTES } from "../services/audio";
import { studio } from "../services/studio";

/** Private cloning: the recording is decoded and stored in this browser only. */
export function CloneVoice() {
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      if (file.size > MAX_UPLOAD_BYTES) throw new Error("This file is over 25 MB. Trim it to a 10 to 20 second clip.");
      const { audio, shortened } = await decodeReference(await file.arrayBuffer());
      await studio.addPrivateVoice(name.trim(), audio);
      setMessage({
        bad: false,
        text: `${name.trim()} is saved and selected.${shortened ? ` Only the first ${MAX_REFERENCE_SECONDS} seconds are used.` : ""}`,
      });
      setName("");
      setFile(null);
      setConsent(false);
      if (input.current) input.current.value = "";
    } catch (error) {
      setMessage({ bad: true, text: error instanceof Error ? error.message : String(error) });
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="panel grid gap-4 p-5 lg:grid-cols-2">
      <div>
        <h2 className="text-lg font-semibold">Clone a voice for yourself</h2>
        <p className="mt-1.5 text-sm text-soft">
          Use 10 to 20 seconds of one person speaking clearly, without music or noise. The recording stays in this browser.
          It is not uploaded, and nobody else can see or use it.
        </p>
      </div>
      <div className="grid gap-3">
        <label className="grid gap-1.5 text-sm">
          Voice name
          <input className="field" value={name} maxLength={40} required onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm">
          Recording
          <input
            ref={input}
            type="file"
            accept="audio/*"
            required
            className="field py-2 file:mr-3 file:rounded-md file:border-0 file:bg-raised file:px-2 file:text-ink"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" className="mt-0.5 size-4" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          This is my voice, or the speaker has agreed to me cloning it.
        </label>
        <button className="btn-primary justify-self-start" disabled={!consent || !file || !name.trim() || busy}>
          <Upload className="size-4" aria-hidden />
          Add private voice
        </button>
        {message && (
          <p role="status" className={`text-sm ${message.bad ? "text-bad" : "text-good"}`}>
            {message.text}
          </p>
        )}
      </div>
    </form>
  );
}
