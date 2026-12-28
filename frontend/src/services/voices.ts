import type { EngineVoice, PrivateVoice, VoiceLibrary, VoiceProfile } from "../types";
import { decodeReference } from "./audio";

const url = (path: string) => new URL(`voices/${path}`, document.baseURI).href;

export async function fetchLibrary(): Promise<VoiceLibrary> {
  const res = await fetch(url("voices.json"));
  if (!res.ok) throw new Error("The shared voice library could not be loaded. Reload the page to try again.");
  return (await res.json()) as VoiceLibrary;
}

export const isUsable = (voice: VoiceProfile) =>
  voice.availability === "available" && (voice.voice_type === "built-in" || voice.reference_audio !== null);

export function defaultVoice(library: VoiceLibrary): VoiceProfile {
  const find = (id: string) => library.voices.find((v) => v.voice_id === id && isUsable(v));
  const voice = find(library.default_voice_id) ?? find(library.fallback_voice_id) ?? library.voices.find(isUsable);
  if (!voice) throw new Error("The shared voice library has no usable voices.");
  return voice;
}

export const previewUrl = (voice: VoiceProfile) => (voice.preview_audio ? url(voice.preview_audio) : null);
export const referenceUrl = (voice: VoiceProfile) => (voice.reference_audio ? url(voice.reference_audio) : null);

/** A voice the visitor can pick: a shared profile or one of their own private clones. */
export type SelectableVoice = { kind: "shared"; profile: VoiceProfile } | { kind: "private"; voice: PrivateVoice };

export const voiceId = (v: SelectableVoice) => (v.kind === "shared" ? v.profile.voice_id : v.voice.id);
export const voiceName = (v: SelectableVoice) => (v.kind === "shared" ? v.profile.display_name : v.voice.name);
export const voiceModel = (v: SelectableVoice) => (v.kind === "shared" ? v.profile.model_id : "pocket-tts");

const references = new Map<string, Float32Array>();

export async function toEngineVoice(v: SelectableVoice): Promise<EngineVoice> {
  if (v.kind === "private") return { key: v.voice.id, reference: v.voice.audio };
  const { profile } = v;
  if (profile.voice_type === "built-in") return { key: profile.voice_id, engineVoice: profile.engine_voice! };
  let reference = references.get(profile.voice_id);
  if (!reference) {
    const res = await fetch(referenceUrl(profile)!);
    if (!res.ok) throw new Error(`The recording for ${profile.display_name} could not be loaded.`);
    reference = (await decodeReference(await res.arrayBuffer())).audio;
    references.set(profile.voice_id, reference);
  }
  return { key: profile.voice_id, reference };
}
