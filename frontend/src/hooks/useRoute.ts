import { useSyncExternalStore } from "react";

export const ROUTES = ["dashboard", "speech", "voices", "history", "settings", "about"] as const;
export type Route = (typeof ROUTES)[number];

const subscribe = (fn: () => void) => {
  window.addEventListener("hashchange", fn);
  return () => window.removeEventListener("hashchange", fn);
};

/** Hash routes, because GitHub Pages answers 404 for any path that is not a real file. */
export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const name = hash.replace(/^#\/?/, "") as Route;
  return ROUTES.includes(name) ? name : "dashboard";
}
