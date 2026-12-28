import { useSyncExternalStore } from "react";
import { studio, type StudioState } from "../services/studio";

export const useStudio = (): StudioState => useSyncExternalStore(studio.subscribe, studio.get);
