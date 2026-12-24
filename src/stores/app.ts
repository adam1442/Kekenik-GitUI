import { create } from "zustand";
import { defaultRemote, fetchRemote, loadSnapshot } from "@/git/workflows";
import type { RepositorySnapshot } from "@/git/types";
import type { AppInfo, Platform, PlatformError } from "@/platform/types";

export type View = "changes" | "history" | "branches" | "stashes" | "settings";
export const VIEWS: View[] = ["changes", "history", "branches", "stashes", "settings"];

export function toPlatformError(error: unknown): PlatformError {
  if (typeof error === "object" && error !== null && "code" in error) {
    const { code, detail } = error as Partial<PlatformError>;
    return { code: String(code), detail: String(detail ?? "") };
  }
  return { code: "io", detail: String(error) };
}

interface AppState {
  platform: Platform | null;
  view: View;
  info: AppInfo | null;
  recent: string[];
  repository: RepositorySnapshot | null;
  error: PlatformError | null;
  busy: boolean;
  fetching: boolean;
  init(platform: Platform): Promise<void>;
  setView(view: View): void;
  clearError(): void;
  pickRepository(): Promise<void>;
  openRepository(path: string): Promise<void>;
  refresh(): Promise<void>;
  /** Resolves with the remote name on success. */
  fetch(): Promise<string | null>;
}

export const useApp = create<AppState>()((set, get) => {
  /** Runs an action, turning any failure into a visible error. */
  async function guard<T>(task: (platform: Platform) => Promise<T>): Promise<T | null> {
    const { platform } = get();
    if (!platform) return null;
    set({ error: null });
    try {
      return await task(platform);
    } catch (error) {
      set({ error: toPlatformError(error) });
      return null;
    }
  }

  async function show(platform: Platform, path: string) {
    const repository = await loadSnapshot(platform.git, path);
    set({ repository, recent: await platform.system.recentRepositories() });
  }

  async function exclusively(task: () => Promise<unknown>) {
    if (get().busy) return;
    set({ busy: true });
    await task();
    set({ busy: false });
  }

  return {
    platform: null,
    view: "changes",
    info: null,
    recent: [],
    repository: null,
    error: null,
    busy: false,
    fetching: false,
    async init(platform) {
      set({ platform });
      await guard(async () => {
        set({
          info: await platform.system.info(),
          recent: await platform.system.recentRepositories(),
        });
      });
      // Continue where the user left off. Not awaited so a large project never
      // delays the window; a moved folder (common on USB drives) is ignored.
      const [last] = get().recent;
      if (last) {
        void exclusively(async () => {
          try {
            await show(platform, await platform.system.openRepository(last));
          } catch {
            // It stays in the recent list, where opening it explains the problem.
          }
        });
      }
    },
    setView: (view) => set({ view }),
    clearError: () => set({ error: null }),
    pickRepository: () =>
      exclusively(() =>
        guard(async (platform) => {
          const path = await platform.system.pickRepository();
          if (path) await show(platform, path);
        }),
      ),
    openRepository: (path) =>
      exclusively(() =>
        guard(async (platform) => {
          await show(platform, await platform.system.openRepository(path));
        }),
      ),
    // Also runs on window focus, so it neither blocks other actions nor
    // hides an error the user has not read yet.
    async refresh() {
      const { platform, repository } = get();
      if (!platform || !repository) return;
      try {
        const next = await loadSnapshot(platform.git, repository.path);
        if (get().repository?.path === repository.path) set({ repository: next });
      } catch (error) {
        set({ error: toPlatformError(error) });
      }
    },
    async fetch() {
      const { repository, fetching } = get();
      const remote = repository && defaultRemote(repository);
      if (!repository || !remote || fetching) return null;
      set({ fetching: true });
      const done = await guard(async (platform) => {
        await fetchRemote(platform.git, repository.path, remote);
        const next = await loadSnapshot(platform.git, repository.path);
        // The user may have opened another project while the network was busy.
        if (get().repository?.path === repository.path) set({ repository: next });
        return remote;
      });
      set({ fetching: false });
      return done;
    },
  };
});
