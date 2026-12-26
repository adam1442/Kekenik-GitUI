import type {
  GitHubTransport,
  GitInfo,
  GitRunner,
  Updater,
  Identity,
  Platform,
  Security,
  TokenStatus,
} from "./types";

export interface MemoryOptions {
  git?: GitRunner;
  settings?: string | null;
  isDesktop?: boolean;
  isMac?: boolean;
  gitVersion?: string | null;
  /** Folder the fake picker returns. */
  pick?: string | null;
  recent?: string[];
  recovered?: boolean;
  security?: Security;
  /** This computer's own Git identity. */
  detected?: Identity;
  identity?: Identity;
  github?: GitHubTransport;
  updater?: Updater;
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
  const gitInfo = (): GitInfo => ({
    path: null,
    version: options.gitVersion ?? null,
    bundled: false,
    usable: Boolean(options.gitVersion),
    minimum: "2.35",
  });
  let security = options.security ?? { trusted: false, blocked: [] };
  let identity: Identity = options.identity ?? { name: "", email: "" };
  let token: TokenStatus = {
    mode: null,
    locked: false,
    unreadable: false,
    dpapiAvailable: false,
  };
  return {
    git: options.git ?? {
      run: async () => {
        throw { code: "git-not-found", detail: "" };
      },
    },
    // There is no file system without the desktop shell.
    files: {
      read: async () => ({ text: null, binary: false, size: 0 }),
      write: noop,
      readBase64: async () => null,
      stateExists: async () => false,
    },
    storage: {
      load: async () => ({
        contents: settings,
        recovered: options.recovered ?? false,
      }),
      save: async (contents) => {
        settings = contents;
      },
    },
    github: options.github ?? {
      request: async () => {
        throw { code: "network", detail: "" };
      },
    },
    system: {
      isDesktop: options.isDesktop ?? false,
      isMac: options.isMac ?? false,
      info: async () => ({
        version: "0.1.0",
        dataDir: null,
        git: gitInfo(),
      }),
      detectGit: async () => gitInfo(),
      pickFolder: async () => options.pick ?? null,
      trustFolder: async () => null,
      adoptRepository: async (folder, name) =>
        remember(name ? `${folder}/${name}` : folder),
      security: async () => security,
      setTrust: async (_, trusted) => (security = { ...security, trusted }),
      openDataFolder: noop,
      openTerminal: noop,
      openWeb: noop,
      updater: options.updater ?? {
        check: async () => ({ supported: false, available: null }),
        download: noop,
        cancel: noop,
        install: noop,
      },
      editor: { get: async () => null, pick: async () => null, clear: noop },
      showFile: noop,
      watch: noop,
      identity: {
        load: async () => identity,
        detect: async () => options.detected ?? { name: "", email: "" },
        save: async (next) => {
          identity = next;
        },
      },
      token: {
        status: async () => token,
        save: async (_, mode) => (token = { ...token, mode }),
        unlock: async () => (token = { ...token, locked: false }),
        forget: async () => (token = { ...token, mode: null, locked: false }),
      },
      forgetRepository: async (path) => {
        const index = recent.indexOf(path);
        if (index >= 0) recent.splice(index, 1);
      },
      createFolder: async (folder, name) => `${folder}/${name}`,
      onFolderDrop: () => {},
      recentRepositories: async () => [...recent],
      openRepository: async (path) => remember(path),
      window: { minimize: noop, toggleMaximize: noop, close: noop },
    },
  };
}
