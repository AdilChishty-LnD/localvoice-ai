import type { HistoryItem } from "../types";

function encodeMp3(wav: Blob, kbps: number): Promise<Blob> {
  const worker = new Worker(new URL("./mp3.worker.ts", import.meta.url), { type: "module" });
  return new Promise<Blob>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<Blob>) => resolve(e.data);
    worker.onerror = () => reject(new Error("The MP3 could not be created. The WAV download still works."));
    worker.postMessage({ wav, kbps });
  }).finally(() => worker.terminate());
}

export async function downloadItem(item: HistoryItem, format: "wav" | "mp3", kbps: number) {
  const blob = format === "mp3" ? await encodeMp3(item.wav, kbps) : item.wav;
  const slug =
    item.text
      .slice(0, 40)
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "") || "speech";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${slug}.${format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
