import { ClipboardCopy, ExternalLink, FileAudio, FileDown } from "lucide-react";
import { useState } from "react";
import { useStudio } from "../hooks/useStudio";
import { studio } from "../services/studio";

const repository = import.meta.env.VITE_REPOSITORY as string | undefined;

/**
 * Colab's free tier does not allow driving a runtime mainly through another website, so there is
 * no live link here. The visitor works in their own notebook and brings the WAV back.
 */
export function CloudMode() {
  const { text } = useStudio();
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ bad: false, text: "Text copied. Paste it into the notebook." });
    } catch {
      setMessage({ bad: true, text: "The browser blocked copying. Select the text and copy it yourself." });
    }
  };
  const bringBack = async (file?: File) => {
    if (!file) return;
    try {
      await studio.importWav(file);
      setMessage({ bad: false, text: "Recording added to your history." });
    } catch (error) {
      setMessage({ bad: true, text: error instanceof Error ? error.message : String(error) });
    }
  };

  return (
    <section className="panel p-5" aria-labelledby="cloud-title">
      <h2 id="cloud-title" className="text-lg font-semibold">
        Generate in your own Google Colab notebook
      </h2>
      <p className="mt-2 max-w-prose text-sm text-soft">
        Status: not connected. This site never connects to Colab, because Google's free tier does not allow it. You run the
        notebook yourself and bring the finished WAV back.
      </p>
      <p className="mt-3 max-w-prose rounded-xl bg-warn/10 p-3 text-sm">
        Text and recordings you put into the notebook go to Google's servers under your Google account. Use local mode for
        anything private.
      </p>
      <ol className="mt-4 grid max-w-prose list-decimal gap-2 pl-5 text-sm marker:text-violet">
        <li>Copy your text, then open the notebook and sign in to Google.</li>
        <li>Choose Runtime, Change runtime type, T4 GPU. A free GPU is not always available.</li>
        <li>Run the cells in order. The first run downloads the Chatterbox model.</li>
        <li>Download the WAV from the notebook and add it here.</li>
      </ol>
      <p className="mt-3 max-w-prose text-sm text-soft">
        Free sessions end when idle, and after 12 hours at most. When that happens, run the cells again from the top.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button className="btn" onClick={copy} disabled={!text.trim()}>
          <ClipboardCopy className="size-4" aria-hidden />
          Copy text
        </button>
        {repository ? (
          <a
            className="btn"
            target="_blank"
            rel="noreferrer"
            href={`https://colab.research.google.com/github/${repository}/blob/main/cloud/LocalVoice_Colab.ipynb`}
          >
            <ExternalLink className="size-4" aria-hidden />
            Open notebook in Colab
          </a>
        ) : (
          <a className="btn" href="./cloud/LocalVoice_Colab.ipynb" download>
            <FileDown className="size-4" aria-hidden />
            Download notebook
          </a>
        )}
        <label className="btn cursor-pointer focus-within:outline-2 focus-within:outline-violet">
          <FileAudio className="size-4" aria-hidden />
          Add finished WAV
          <input
            type="file"
            accept=".wav,audio/wav"
            className="sr-only"
            onChange={(e) => {
              void bringBack(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {message && (
        <p role="status" className={`mt-3 text-sm ${message.bad ? "text-bad" : "text-good"}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}
