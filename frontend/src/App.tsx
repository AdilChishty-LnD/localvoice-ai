import { AudioLines, Clock, House, Info, Library, SlidersHorizontal, X } from "lucide-react";
import { useEffect } from "react";
import { EngineStatus } from "./components/EngineStatus";
import { useRoute, type Route } from "./hooks/useRoute";
import { useStudio } from "./hooks/useStudio";
import { About } from "./pages/About";
import { Dashboard } from "./pages/Dashboard";
import { History } from "./pages/History";
import { SettingsPage } from "./pages/Settings";
import { Speech } from "./pages/Speech";
import { Voices } from "./pages/Voices";
import { studio } from "./services/studio";

const NAV = [
  { route: "dashboard", label: "Dashboard", short: "Home", icon: House, page: Dashboard },
  { route: "speech", label: "Text to Speech", short: "Speech", icon: AudioLines, page: Speech },
  { route: "voices", label: "Voice Library", short: "Voices", icon: Library, page: Voices },
  { route: "history", label: "History", short: "History", icon: Clock, page: History },
  { route: "settings", label: "Settings", short: "Settings", icon: SlidersHorizontal, page: SettingsPage },
  { route: "about", label: "About", short: "About", icon: Info, page: About },
] satisfies { route: Route; label: string; short: string; icon: typeof House; page: () => React.ReactNode }[];

export default function App() {
  const route = useRoute();
  const { notice, fatal } = useStudio();
  const current = NAV.find((n) => n.route === route)!;
  const Page = current.page;

  useEffect(() => {
    document.title = `${current.label} · LocalVoice AI`;
    window.scrollTo(0, 0);
  }, [current.label]);

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line p-4 md:flex">
        <a href="#/dashboard" className="mb-8 flex items-center gap-3 px-2 pt-2 text-lg font-semibold tracking-tight">
          <img src="./icon.svg" alt="" className="size-9" />
          LocalVoice
        </a>
        <nav aria-label="Main" className="grid gap-1">
          {NAV.map(({ route: r, label, icon: Icon }) => (
            <a
              key={r}
              href={`#/${r}`}
              aria-current={r === route ? "page" : undefined}
              className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium text-soft transition-colors hover:bg-panel hover:text-ink aria-[current=page]:bg-raised aria-[current=page]:text-ink"
            >
              <Icon className="size-4.5" aria-hidden />
              {label}
            </a>
          ))}
        </nav>
        <div className="mt-auto">
          <EngineStatus compact />
        </div>
      </aside>

      <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 md:px-8 md:py-8">
        {notice && (
          <div role="status" className="panel mb-5 flex items-start gap-3 border-warn/40 p-4 text-sm">
            <p className="flex-1">{notice}</p>
            <button onClick={studio.dismissNotice} aria-label="Dismiss message">
              <X className="size-4" />
            </button>
          </div>
        )}
        {fatal ? (
          <div role="alert" className="panel max-w-xl p-6">
            <h1 className="text-xl font-semibold">LocalVoice cannot start here</h1>
            <p className="mt-2 text-soft">{fatal}</p>
          </div>
        ) : (
          <Page />
        )}
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-6 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {NAV.map(({ route: r, short, icon: Icon }) => (
          <a
            key={r}
            href={`#/${r}`}
            aria-current={r === route ? "page" : undefined}
            className="grid justify-items-center gap-1 py-2.5 text-[0.7rem] text-soft aria-[current=page]:text-violet"
          >
            <Icon className="size-5" aria-hidden />
            {short}
          </a>
        ))}
      </nav>
    </div>
  );
}
