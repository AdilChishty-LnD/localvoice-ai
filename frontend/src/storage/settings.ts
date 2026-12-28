import type { BackendPreference, Quality } from "../types";

export interface Settings {
  mode: "local" | "cloud";
  voiceId: string | null;
  /** Pocket TTS language bundle. */
  pocketLanguage: string;
  speed: number;
  quality: Quality;
  format: "wav" | "mp3";
  mp3Kbps: number;
  chunkSize: number;
  backend: BackendPreference;
  autoLoad: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  mode: "local",
  voiceId: null,
  pocketLanguage: "english_2026-04",
  speed: 1,
  quality: "fast",
  format: "wav",
  mp3Kbps: 128,
  chunkSize: 300,
  backend: "auto",
  autoLoad: true,
};

const KEY = "localvoice-settings";

export function readSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    // Ignore anything of the wrong type, so a damaged entry cannot break the app.
    const valid = Object.entries(saved).filter(([k, v]) => {
      const fallback = DEFAULT_SETTINGS[k as keyof Settings];
      return k in DEFAULT_SETTINGS && (fallback === null ? typeof v === "string" : typeof v === typeof fallback);
    });
    return { ...DEFAULT_SETTINGS, ...Object.fromEntries(valid) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function writeSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage is blocked: settings last for this visit only.
  }
}
