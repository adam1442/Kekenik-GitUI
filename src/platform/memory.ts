import type { GitRunner, Platform } from "./types";

export interface MemoryOptions {
  git?: GitRunner;
  settings?: string | null;
  isDesktop?: boolean;
  isMac?: boolean;
  gitVersion?: string | null;
  /** Folder the fake picker returns. */
  pick?: string | null;
  recent?: string[];
}

/** Keeps everything in memory. Used by tests and by the plain web preview. */
export function createMemoryPlatform(options: MemoryOptions = {}): Platform {
  let settings = options.settings ?? null;
  const recent = [...(options.recent ?? [])];
  const remember = (path: string) => {
    const index = recent.indexOf(path);
    if (index >= 0) recent.splice(index, 1);
    recent.unshift(path);
    return path;
  };
  const noop = async () => {};
  return {
    git: options.git ?? {
      run: async () => {
        throw { code: "git-not-found", detail: "" };
      },
    },
    storage: {
      load: async () => settings,
      save: async (contents) => {
        settings = contents;
      },
    },
    system: {
      isDesktop: options.isDesktop ?? false,
      isMac: options.isMac ?? false,
      info: async () => ({
        version: "0.1.0",
        dataDir: null,
        gitVersion: options.gitVersion ?? null,
      }),
      pickRepository: async () => (options.pick ? remember(options.pick) : null),
      recentRepositories: async () => [...recent],
      openRepository: async (path) => remember(path),
      window: { minimize: noop, toggleMaximize: noop, close: noop },
    },
  };
}
