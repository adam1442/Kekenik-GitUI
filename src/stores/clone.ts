/** A download in progress. Kept outside the screen so leaving it changes nothing. */
import { create } from "zustand";
import { cloneRepository, type Progress } from "@/git";
import type { Platform, PlatformError } from "@/platform/types";
import { toPlatformError } from "./app";

interface CloneState {
  running: boolean;
  /** Name of the folder being downloaded or last downloaded. */
  name: string;
  progress: Progress | null;
  line: string;
  /** The opened project's path once the download is complete. */
  path: string | null;
  error: PlatformError | null;
  cancelled: boolean;
  start(platform: Platform, url: string, parent: string, name: string): Promise<void>;
  cancel(): void;
  reset(): void;
}

let abort: AbortController | null = null;

export const useClone = create<CloneState>()((set, get) => ({
  running: false,
  name: "",
  progress: null,
  line: "",
  path: null,
  error: null,
  cancelled: false,
  async start(platform, url, parent, name) {
    if (get().running) return;
    abort = new AbortController();
    const idle = { progress: null, line: "", path: null, error: null, cancelled: false };
    set({ ...idle, running: true, name });
    try {
      await cloneRepository(platform.git, parent, url.trim(), {
        directory: name,
        signal: abort.signal,
        // Large projects take far longer than an ordinary command.
        timeoutMs: 6 * 60 * 60 * 1000,
        onProgress: (progress, line) =>
          set({ line, progress: progress ?? get().progress }),
      });
      set({ path: await platform.system.adoptRepository(parent, name) });
    } catch (error) {
      const failure = toPlatformError(error);
      if (failure.code === "cancelled") set({ cancelled: true });
      else set({ error: failure });
    }
    abort = null;
    set({ running: false });
  },
  cancel: () => abort?.abort(),
  reset: () => {
    if (!get().running) set({ path: null, error: null, cancelled: false, name: "" });
  },
}));
