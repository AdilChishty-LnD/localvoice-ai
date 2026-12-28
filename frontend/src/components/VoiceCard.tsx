import { Check, Play, Square, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { MODELS } from "../config/models";
import {
  isUsable,
  previewUrl,
  referenceUrl,
  voiceId,
  voiceModel,
  voiceName,
  type SelectableVoice,
} from "../services/voices";
import { wavBlob, toInt16 } from "../services/audio";
import { languageName } from "./format";

// One preview at a time across the whole page.
let playing: { audio: HTMLAudioElement; stop: () => void } | null = null;

export function PreviewButton({ source, label }: { source: () => string; label: string }) {
  const [active, setActive] = useState(false);
  const stop = () => {
    playing?.audio.pause();
    playing?.stop();
    playing = null;
  };
  useEffect(() => () => void (active && stop()), [active]);

  const toggle = () => {
    if (active) return stop();
    stop();
    const audio = new Audio(source());
    playing = { audio, stop: () => setActive(false) };
    audio.onended = audio.onerror = stop;
    setActive(true);
    audio.play().catch(stop);
  };
  return (
    <button className="btn min-h-9 px-3" onClick={toggle} aria-pressed={active}>
      {active ? <Square className="size-3.5 fill-current" aria-hidden /> : <Play className="size-3.5 fill-current" aria-hidden />}
      {label}
    </button>
  );
}

interface Props {
  voice: SelectableVoice;
  selected: boolean;
  onSelect: () => void;
  onDelete?: () => void;
}

export function VoiceCard({ voice, selected, onSelect, onDelete }: Props) {
  const profile = voice.kind === "shared" ? voice.profile : null;
  const usable = !profile || isUsable(profile);
  const preview = profile && previewUrl(profile);
  const reference = profile && referenceUrl(profile);
  const name = voiceName(voice);

  return (
    <article
      className={`panel flex flex-col p-4 transition-colors ${selected ? "border-violet" : ""} ${usable ? "" : "border-dashed"}`}
      data-voice={voiceId(voice)}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold">{name}</h3>
        <span
          className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${
            !usable ? "bg-warn/15 text-warn" : voice.kind === "private" ? "bg-blue/15 text-blue" : "bg-violet/15 text-violet"
          }`}
        >
          {!usable ? "Awaiting recording" : voice.kind === "private" ? "Only you" : profile!.voice_type === "cloned" ? "Cloned" : "Built-in"}
        </span>
      </div>
      <p className="mt-1.5 flex-1 text-sm text-soft">
        {profile?.description ?? "Your own clone. It is stored in this browser and nobody else can use it."}
      </p>
      <p className="mt-3 text-xs text-soft">
        {MODELS[voiceModel(voice)].name}
        {profile && ` · ${languageName(profile.language)}`}
        {profile?.license && ` · ${profile.license}`}
      </p>
      {usable && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={selected ? "btn min-h-9 border-violet px-3" : "btn min-h-9 px-3"} onClick={onSelect} aria-pressed={selected}>
            {selected && <Check className="size-4 text-violet" aria-hidden />}
            {selected ? "Selected" : "Use voice"}
            <span className="sr-only">: {name}</span>
          </button>
          {preview && <PreviewButton source={() => preview} label="Preview" />}
          {reference && <PreviewButton source={() => reference} label="Original" />}
          {voice.kind === "private" && (
            <PreviewButton source={() => URL.createObjectURL(wavBlob([toInt16(voice.voice.audio)]))} label="Original" />
          )}
          {onDelete && (
            <button className="btn min-h-9 px-3" onClick={onDelete} aria-label={`Delete ${name}`}>
              <Trash2 className="size-4" aria-hidden />
            </button>
          )}
        </div>
      )}
    </article>
  );
}
