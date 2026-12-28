import { useState } from "react";
import { CloneVoice } from "../components/CloneVoice";
import { VoiceCard } from "../components/VoiceCard";
import { useStudio } from "../hooks/useStudio";
import { studio } from "../services/studio";
import { voiceId } from "../services/voices";
import type { VoiceProfile } from "../types";

const FILTERS: { label: string; test: (v: VoiceProfile) => boolean }[] = [
  { label: "All", test: () => true },
  { label: "Cloned", test: (v) => v.voice_type === "cloned" },
  { label: "American", test: (v) => v.voice_type === "built-in" && v.language === "en-US" },
  { label: "British", test: (v) => v.voice_type === "built-in" && v.language === "en-GB" },
];

const GRID = "grid gap-4 sm:grid-cols-2 xl:grid-cols-3";

export function Voices() {
  const { library, privateVoices, job } = useStudio();
  const [filter, setFilter] = useState(0);
  const current = studio.selectedVoice();
  if (!library || !current) return <p className="text-soft">Loading voices…</p>;
  const select = (id: string) => job.status !== "running" && studio.updateSettings({ voiceId: id });

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Voice Library</h1>
      <p className="mt-2 max-w-prose text-sm text-soft">
        Everyone who opens this site sees the same shared voices, and only the site maintainer can change them. Shared voice
        files are public: anyone can download them, including the original recordings.
      </p>

      {privateVoices.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-semibold">Your private voices</h2>
          <div className={GRID}>
            {privateVoices.map((v) => (
              <VoiceCard
                key={v.id}
                voice={{ kind: "private", voice: v }}
                selected={voiceId(current) === v.id}
                onSelect={() => select(v.id)}
                onDelete={() => confirm(`Delete "${v.name}" from this browser?`) && void studio.removePrivateVoice(v.id)}
              />
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Shared voices</h2>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filter voices">
            {FILTERS.map((f, i) => (
              <button
                key={f.label}
                aria-pressed={filter === i}
                onClick={() => setFilter(i)}
                className="min-h-9 rounded-lg px-3 text-sm text-soft hover:text-ink aria-pressed:bg-raised aria-pressed:text-ink"
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className={GRID}>
          {library.voices
            .filter((v) => v.availability !== "disabled" && FILTERS[filter].test(v))
            .map((v) => (
              <VoiceCard
                key={v.voice_id}
                voice={{ kind: "shared", profile: v }}
                selected={voiceId(current) === v.voice_id}
                onSelect={() => select(v.voice_id)}
              />
            ))}
        </div>
      </section>

      <div className="mt-8">
        <CloneVoice />
      </div>
    </>
  );
}
