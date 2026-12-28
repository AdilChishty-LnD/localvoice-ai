import { Download, LoaderCircle, Pause, Play, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useStudio } from "../hooks/useStudio";
import { downloadItem } from "../services/download";
import { studio } from "../services/studio";
import type { HistoryItem } from "../types";
import { clock } from "./format";

export function Player({ item, autoPlay = false }: { item: HistoryItem; autoPlay?: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [src, setSrc] = useState<string>();
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [volume, setVolume] = useState(1);
  const [busy, setBusy] = useState<"wav" | "mp3" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { settings } = useStudio();

  useEffect(() => {
    const url = URL.createObjectURL(item.wav);
    setSrc(url);
    setTime(0);
    return () => URL.revokeObjectURL(url);
  }, [item]);

  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function tick() {
      setTime(audio.current?.currentTime ?? 0);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const save = async (format: "wav" | "mp3") => {
    setBusy(format);
    setError(null);
    studio.updateSettings({ format });
    try {
      await downloadItem(item, format, settings.mp3Kbps);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(null);
  };

  const formats = settings.format === "mp3" ? (["mp3", "wav"] as const) : (["wav", "mp3"] as const);
  const progress = time / item.duration;

  return (
    <div className="panel p-4 md:p-5" data-testid="player">
      <audio
        ref={audio}
        src={src}
        autoPlay={autoPlay}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setTime(0)}
      />
      <div className="flex items-center gap-4">
        <button
          className="grid size-12 shrink-0 place-items-center rounded-full bg-violet text-canvas transition-[filter] hover:brightness-110"
          onClick={() => (playing ? audio.current?.pause() : void audio.current?.play())}
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 translate-x-px fill-current" />}
        </button>
        <div className="relative h-14 min-w-0 flex-1">
          <svg
            viewBox={`0 0 ${item.peaks.length * 3} 100`}
            preserveAspectRatio="none"
            className="size-full"
            aria-hidden
          >
            {item.peaks.map((p, i) => (
              <rect
                key={i}
                x={i * 3}
                y={50 - Math.max(2, p * 48)}
                width={2}
                height={Math.max(4, p * 96)}
                rx={1}
                fill={(i + 0.5) / item.peaks.length <= progress ? "var(--color-violet)" : "var(--color-line)"}
              />
            ))}
          </svg>
          <input
            type="range"
            aria-label="Seek"
            aria-valuetext={`${clock(time)} of ${clock(item.duration)}`}
            className="absolute inset-0 size-full cursor-pointer opacity-0 focus-visible:opacity-40"
            min={0}
            max={item.duration}
            step={0.01}
            value={Math.min(time, item.duration)}
            onChange={(e) => {
              const t = Number(e.target.value);
              if (audio.current) audio.current.currentTime = t;
              setTime(t);
            }}
          />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <span className="text-sm text-soft tabular-nums">
          {clock(time)} / {clock(item.duration)}
        </span>
        <label className="flex items-center gap-2 text-soft">
          <Volume2 className="size-4" aria-hidden />
          <span className="sr-only">Volume</span>
          <input
            type="range"
            className="w-24"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => {
              const v = Number(e.target.value);
              setVolume(v);
              if (audio.current) audio.current.volume = v;
            }}
          />
        </label>
        <div className="ml-auto flex gap-2">
          {formats.map((format) => (
            <button key={format} className="btn" disabled={busy !== null} onClick={() => save(format)}>
              {busy === format ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
              ) : (
                <Download className="size-4" aria-hidden />
              )}
              {format.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
