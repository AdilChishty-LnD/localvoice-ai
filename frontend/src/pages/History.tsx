import { Trash2 } from "lucide-react";
import { Player } from "../components/Player";
import { useStudio } from "../hooks/useStudio";
import { studio } from "../services/studio";

export function History() {
  const { history } = useStudio();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">History</h1>
        {history.length > 0 && (
          <button
            className="btn"
            onClick={() => confirm("Delete every recording from this browser? This cannot be undone.") && void studio.clearHistory()}
          >
            <Trash2 className="size-4" aria-hidden />
            Delete all
          </button>
        )}
      </div>
      <p className="mt-2 max-w-prose text-sm text-soft">
        Recordings are stored in this browser only. Download anything you need to keep, because clearing browser data deletes them.
      </p>
      {history.length === 0 ? (
        <p className="panel mt-6 p-6 text-soft">
          Nothing here yet.{" "}
          <a href="#/speech" className="link">
            Generate your first recording
          </a>
          .
        </p>
      ) : (
        <ul className="mt-6 grid gap-6">
          {history.map((h) => (
            <li key={h.id} className="grid gap-3">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2">{h.text}</p>
                  <p className="mt-1 text-sm text-soft">
                    {h.voiceName} · {h.engine} · {new Date(h.createdAt).toLocaleString()}
                  </p>
                </div>
                <button className="btn px-3" onClick={() => void studio.removeHistory(h.id)} aria-label="Delete this recording">
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
              <Player item={h} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
