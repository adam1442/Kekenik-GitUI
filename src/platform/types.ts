export interface GitResult {
  code: number;
  stdout: string;
  stderr: string;
}

export interface GitRunner {
  /** Runs `git <args>` inside an opened repository. Never goes through a shell. */
  run(repository: string, args: readonly string[]): Promise<GitResult>;
}

/** Persisted settings document. The only place app state may be saved. */
export interface Storage {
  load(): Promise<string | null>;
  save(contents: string): Promise<void>;
}

export interface AppInfo {
  version: string;
  /** `null` when nothing is persisted (web preview). */
  dataDir: string | null;
  gitVersion: string | null;
}

export interface System {
  /** True inside the desktop shell, where window controls and Git exist. */
  isDesktop: boolean;
  isMac: boolean;
  info(): Promise<AppInfo>;
  /** Native folder picker. Resolves `null` when the user cancels. */
  pickRepository(): Promise<string | null>;
  recentRepositories(): Promise<string[]>;
  openRepository(path: string): Promise<string>;
  window: {
    minimize(): Promise<void>;
    toggleMaximize(): Promise<void>;
    close(): Promise<void>;
  };
}

export interface Platform {
  git: GitRunner;
  storage: Storage;
  system: System;
}

/** Shape of errors thrown by platform implementations. */
export interface PlatformError {
  code: string;
  detail: string;
}
