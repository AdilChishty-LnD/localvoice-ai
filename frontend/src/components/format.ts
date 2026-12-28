export const megabytes = (bytes: number) =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`;

export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const names = new Intl.DisplayNames(["en"], { type: "language" });
export const languageName = (tag: string) => names.of(tag) ?? tag;

export const backendName = (b: "wasm" | "webgpu") => (b === "webgpu" ? "Graphics (WebGPU)" : "Processor (WASM)");
