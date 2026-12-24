import { create } from "zustand";
import { defaultRemote, fetchRemote, loadSnapshot } from "@/git/workflows";
import type { RepositorySnapshot } from "@/git/types";
import type { AppInfo, Platform, PlatformError, Security } from "@/platform/types";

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
  /** Last line git reported while fetching. */
  progress: string;
  /** Protection of the open project; `null` until known. */
  security: Security | null;
  detectGit(): Promise<void>;
  setTrust(trusted: boolean): Promise<void>;
  cancelFetch(): void;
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
    set({
      repository,
      security: await platform.system.security(path),
      recent: await platform.system.recentRepositories(),
    });
  }

  async function exclusively(task: () => Promise<unknown>) {
    if (get().busy) return;
    set({ busy: true });
    await task();
    set({ busy: false });
  }

  let fetchAbort: AbortController | null = null;

  return {
    platform: null,
    view: "changes",
    info: null,
    recent: [],
    repository: null,
    error: null,
    busy: false,
    fetching: false,
    progress: "",
    security: null,
    detectGit: () =>
      exclusively(() =>
        guard(async (platform) => {
          const git = await platform.system.detectGit();
          const { info } = get();
          if (info) set({ info: { ...info, git } });
        }),
      ),
    async setTrust(trusted) {
      const { repository } = get();
      if (!repository) return;
      await guard(async (platform) => {
        const security = await platform.system.setTrust(repository.path, trusted);
        if (get().repository?.path === repository.path) set({ security });
      });
    },
    cancelFetch: () => fetchAbort?.abort(),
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
      fetchAbort = new AbortController();
      set({ fetching: true, progress: "" });
      const { signal } = fetchAbort;
      const done = await guard(async (platform) => {
        try {
          await fetchRemote(platform.git, repository.path, remote, {
            signal,
            onProgress: (progress) => set({ progress }),
          });
        } catch (error) {
          // Stopping on request is not a failure.
          if (toPlatformError(error).code === "cancelled") return null;
          throw error;
        }
        const next = await loadSnapshot(platform.git, repository.path);
        // The user may have opened another project while the network was busy.
        if (get().repository?.path === repository.path) set({ repository: next });
        return remote;
      });
      fetchAbort = null;
      set({ fetching: false, progress: "" });
      return done;
    },
  };
});
