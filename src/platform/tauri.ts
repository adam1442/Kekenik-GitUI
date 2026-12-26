import { Channel, invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { GitRunner, Platform, RepoFiles } from "./types";

let operations = 0;

const git: GitRunner = {
  async run(repository, args, { stdin, timeoutMs, signal, onProgress } = {}) {
    if (signal?.aborted) throw { code: "cancelled", detail: "" };
    const operationId = signal ? `op-${Date.now()}-${++operations}` : null;
    const progress = new Channel<string>();
    if (onProgress) progress.onmessage = onProgress;
    const cancel = () => void invoke("git_cancel", { operationId });
    const result = invoke<Awaited<ReturnType<GitRunner["run"]>>>("git_run", {
      repository,
      args,
      stdin,
      timeoutMs,
      operationId,
      onProgress: progress,
    });
    // Sent after `git_run`, so Rust already knows the operation.
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      return await result;
    } finally {
      signal?.removeEventListener("abort", cancel);
    }
  },
};

const files: RepoFiles = {
  read: (repository, path) => invoke("file_read", { repository, path }),
  write: (repository, path, text) => invoke("file_write", { repository, path, text }),
  readBase64: (repository, path) => invoke("file_read_base64", { repository, path }),
  stateExists: (repository, name) => invoke("repo_state_exists", { repository, name }),
};

export function createTauriPlatform(): Platform {
  const isMac = navigator.userAgent.includes("Mac");
  return {
    git,
    files,
    storage: {
      load: () => invoke("settings_load"),
      save: (contents) => invoke("settings_save", { contents }),
    },
    github: {
      request: (method, path, body) => invoke("github_api", { method, path, body }),
    },
    system: {
      isDesktop: true,
      isMac,
      info: () => invoke("app_info"),
      detectGit: () => invoke("git_detect"),
      forgetRepository: (path) => invoke("repo_forget", { path }),
      createFolder: (folder, name) => invoke("folder_create", { folder, name }),
      onFolderDrop(handler) {
        const onDrop = new Channel<string>();
        onDrop.onmessage = handler;
        void invoke("drop_listen", { onDrop });
      },
      recentRepositories: () => invoke("repo_recent"),
      openRepository: (path) => invoke("repo_open", { path }),
      pickFolder: () => invoke("folder_pick"),
      trustFolder: () => invoke("folder_trust"),
      adoptRepository: (folder, name) => invoke("repo_adopt", { folder, name }),
      security: (repository) => invoke("repo_security", { repository }),
      setTrust: (repository, trusted) => invoke("repo_trust", { repository, trusted }),
      openDataFolder: () => invoke("open_data_folder"),
      openTerminal: (repository) => invoke("open_terminal", { repository }),
      openWeb: (url) => invoke("open_web", { url }),
      updater: {
        check: () => invoke("update_check"),
        download(onProgress) {
          const channel = new Channel<number>();
          channel.onmessage = onProgress;
          return invoke("update_download", { onProgress: channel });
        },
        cancel: () => invoke("update_cancel"),
        install: () => invoke("update_install"),
      },
      editor: {
        get: () => invoke("editor_get"),
        pick: () => invoke("editor_pick"),
        clear: () => invoke("editor_clear"),
      },
      showFile: (repository, path, reveal) =>
        invoke("file_show", { repository, path, reveal }),
      watch(repository, handler) {
        const onChange = new Channel<boolean>();
        onChange.onmessage = () => handler();
        return invoke("repo_watch", { repository, onChange });
      },
      identity: {
        load: () => invoke("identity_load"),
        detect: () => invoke("identity_detect"),
        save: (identity) => invoke("identity_save", { identity }),
      },
      token: {
        status: () => invoke("token_status"),
        save: (token, mode, passphrase) =>
          invoke("token_save", { token, mode, passphrase }),
        unlock: (passphrase) => invoke("token_unlock", { passphrase }),
        forget: () => invoke("token_forget"),
      },
      window: {
        minimize: () => getCurrentWindow().minimize(),
        toggleMaximize: () => getCurrentWindow().toggleMaximize(),
        close: () => getCurrentWindow().close(),
      },
    },
  };
}
