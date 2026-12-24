import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { AppInfo, GitResult, Platform } from "./types";

export function createTauriPlatform(): Platform {
  const isMac = navigator.userAgent.includes("Mac");
  return {
    git: {
      run: (repository, args) => invoke<GitResult>("git_run", { repository, args }),
    },
    storage: {
      load: () => invoke<string | null>("settings_load"),
      save: (contents) => invoke("settings_save", { contents }),
    },
    system: {
      isDesktop: true,
      isMac,
      info: () => invoke<AppInfo>("app_info"),
      pickRepository: () => invoke<string | null>("repo_pick"),
      recentRepositories: () => invoke<string[]>("repo_recent"),
      openRepository: (path) => invoke<string>("repo_open", { path }),
      window: {
        minimize: () => getCurrentWindow().minimize(),
        toggleMaximize: () => getCurrentWindow().toggleMaximize(),
        close: () => getCurrentWindow().close(),
      },
    },
  };
}
