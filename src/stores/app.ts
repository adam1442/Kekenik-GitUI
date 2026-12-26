import { create } from "zustand";
import { initRepository } from "@/git/setup";
import { loadSnapshot } from "@/git/workflows";
import type { RepositorySnapshot } from "@/git/types";
import type { AppInfo, Platform, PlatformError, Security } from "@/platform/types";

export type View = "changes" | "history" | "branches" | "stashes" | "settings" | "tools";
export const VIEWS: View[] = [
  "changes",
  "history",
  "branches",
  "stashes",
  "settings",
  "tools",
];

export function toPlatformError(error: unknown): PlatformError {
  if (typeof error === "object" && error !== null && "code" in error) {
    const { code, detail } = error as Partial<PlatformError>;
    return { code: String(code), detail: String(detail ?? "") };
  }
  return { code: "io", detail: String(error) };
}

export type Dialog =
  | { kind: "init"; folder: string }
  | { kind: "create" }
  | { kind: "publish" }
  | { kind: "switcher" }
  | { kind: "trust" };

interface AppState {
  /** `clone` is the full-width sign-in and download screen. */
  screen: "main" | "clone";
  dialog: Dialog | null;
  showScreen(screen: "main" | "clone"): void;
  showDialog(dialog: Dialog | null): void;
  /** Opens a folder the user picked or dropped, offering to set up Git. */
  openFolder(folder: string): Promise<void>;
  /** Makes a picked folder a Git project and opens it. */
  initialize(folder: string): Promise<void>;
  forgetRepository(path: string): Promise<void>;
  /** Accepts a folder Git refused because another account owns it. */
  trustFolder(): Promise<void>;
  platform: Platform | null;
  view: View;
  info: AppInfo | null;
  recent: string[];
  repository: RepositorySnapshot | null;
  error: PlatformError | null;
  busy: boolean;
  /** Protection of the open project; `null` until known. */
  security: Security | null;
  detectGit(): Promise<void>;
  setTrust(trusted: boolean): Promise<void>;
  /** The last project is still loading, so Welcome must not flash up. */
  restoring: boolean;
  init(platform: Platform): Promise<void>;
  setView(view: View): void;
  clearError(): void;
  pickRepository(): Promise<void>;
  openRepository(path: string): Promise<void>;
  refresh(): Promise<void>;
}

let refreshes = 0;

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

  /** Shows a project and asks about trust the first time it is seen. */
  async function reveal(platform: Platform, path: string, unknown: boolean) {
    await show(platform, path);
    set({ screen: "main", view: "changes" });
    const { security } = get();
    if (unknown && security && !security.trusted && security.blocked.length > 0) {
      set({ dialog: { kind: "trust" } });
    }
  }

  async function adopt(platform: Platform, folder: string) {
    const before = get().recent;
    let path: string;
    try {
      path = await platform.system.adoptRepository(folder, null);
    } catch (error) {
      if (toPlatformError(error).code !== "not-a-repository") throw error;
      set({ dialog: { kind: "init", folder } });
      return;
    }
    await reveal(platform, path, !before.includes(path));
  }

  async function exclusively(task: () => Promise<unknown>) {
    if (get().busy) return;
    set({ busy: true });
    await task();
    set({ busy: false });
  }

  return {
    platform: null,
    restoring: false,
    view: "changes",
    screen: "main",
    dialog: null,
    showScreen: (screen) => set({ screen, error: null }),
    showDialog: (dialog) => set({ dialog }),
    openFolder: (folder) =>
      exclusively(() => guard((platform) => adopt(platform, folder))),
    initialize: (folder) =>
      exclusively(() =>
        guard(async (platform) => {
          await initRepository(platform.git, folder);
          const path = await platform.system.adoptRepository(folder, null);
          await reveal(platform, path, false);
        }),
      ),
    async forgetRepository(path) {
      await guard(async (platform) => {
        await platform.system.forgetRepository(path);
        set({ recent: await platform.system.recentRepositories() });
        if (get().repository?.path === path) set({ repository: null, security: null });
      });
    },
    trustFolder: () =>
      exclusively(() =>
        guard(async (platform) => {
          const path = await platform.system.trustFolder();
          if (path) await reveal(platform, path, true);
        }),
      ),
    info: null,
    recent: [],
    repository: null,
    error: null,
    busy: false,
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
        set({ restoring: true });
        void exclusively(async () => {
          try {
            await show(platform, await platform.system.openRepository(last));
          } catch {
            // It stays in the recent list, where opening it explains the problem.
          } finally {
            set({ restoring: false });
          }
        });
      }
    },
    setView: (view) => set({ view }),
    clearError: () => set({ error: null }),
    pickRepository: () =>
      exclusively(() =>
        guard(async (platform) => {
          const folder = await platform.system.pickFolder();
          if (folder) await adopt(platform, folder);
        }),
      ),
    openRepository: (path) =>
      exclusively(() =>
        guard(async (platform) => {
          await reveal(platform, await platform.system.openRepository(path), false);
        }),
      ),
    // Also runs on window focus, so it neither blocks other actions nor
    // hides an error the user has not read yet.
    async refresh() {
      const { platform, repository } = get();
      if (!platform || !repository) return;
      const request = ++refreshes;
      try {
        const next = await loadSnapshot(platform.git, repository.path);
        // A slower, older read must not replace a newer one.
        if (request === refreshes && get().repository?.path === repository.path) {
          set({ repository: next });
        }
      } catch (error) {
        set({ error: toPlatformError(error) });
      }
    },
  };
});
