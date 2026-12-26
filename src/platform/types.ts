export interface GitResult {
  code: number;
  /** Bytes that are not UTF-8 are escaped; see `git/bytes.ts`. */
  stdout: string;
  stderr: string;
  /** The output was too large and has been cut off. */
  truncated?: boolean;
}

export interface RunOptions {
  /** Data for git to read, for example NUL-separated paths. */
  stdin?: string;
  timeoutMs?: number;
  /** Aborting stops git; the call rejects with code `cancelled`. */
  signal?: AbortSignal;
  /** Receives progress lines while git works. */
  onProgress?: (line: string) => void;
}

export interface GitRunner {
  /** Runs `git <args>` inside an opened repository. Never goes through a shell. */
  run(
    repository: string,
    args: readonly string[],
    options?: RunOptions,
  ): Promise<GitResult>;
}

export interface FileContent {
  /** `null` for binary or oversized files. */
  text: string | null;
  binary: boolean;
  size: number;
}

/** Narrow access to an opened repository, for what git cannot report. */
export interface RepoFiles {
  /** Reads a work tree file. `path` is relative to the repository root. */
  read(repository: string, path: string): Promise<FileContent>;
  /** Replaces a work tree file; never inside `.git` or through a link. */
  write(repository: string, path: string, text: string): Promise<void>;
  /** The bytes of a work tree file as base64; `null` when too big to preview. */
  readBase64(repository: string, path: string): Promise<string | null>;
  /** Whether a fixed state file such as `MERGE_HEAD` exists in the git folder. */
  stateExists(repository: string, name: StateFile): Promise<boolean>;
}

export type StateFile =
  | "MERGE_HEAD"
  | "CHERRY_PICK_HEAD"
  | "REVERT_HEAD"
  | "rebase-merge"
  | "rebase-apply"
  | "sequencer";

/** The settings document. The only place app state may be saved. */
export interface Storage {
  /** `recovered` means a damaged file was set aside. */
  load(): Promise<{ contents: string | null; recovered: boolean }>;
  save(contents: string): Promise<void>;
}

export interface GitInfo {
  path: string | null;
  version: string | null;
  /** The copy in the `git/` folder beside the program. */
  bundled: boolean;
  /** Found and new enough. */
  usable: boolean;
  minimum: string;
}

export interface AppInfo {
  version: string;
  /** `null` when nothing is persisted (web preview). */
  dataDir: string | null;
  git: GitInfo;
}

export interface Security {
  trusted: boolean;
  /** Settings of the project that stay switched off until it is trusted. */
  blocked: string[];
}

export interface Identity {
  name: string;
  email: string;
}

export type TokenMode = "memory" | "dpapi" | "passphrase";

export interface TokenStatus {
  mode: TokenMode | null;
  locked: boolean;
  unreadable: boolean;
  dpapiAvailable: boolean;
}

export interface GitHubResponse {
  status: number;
  body: string;
  /** There is another page of results. */
  more: boolean;
}

/** The fixed calls to api.github.com. The token is added outside the page. */
export interface GitHubTransport {
  request(method: "GET" | "POST", path: string, body?: string): Promise<GitHubResponse>;
}

export interface UpdateStatus {
  /** This copy is a release package that can replace itself. */
  supported: boolean;
  /** A newer published release, or `null` when up to date. */
  available: { version: string; notes: string; size: number } | null;
}

/** The portable updater; the work and all verification happen in Rust. */
export interface Updater {
  check(): Promise<UpdateStatus>;
  /** `onProgress` reports the bytes received so far. */
  download(onProgress: (received: number) => void): Promise<void>;
  cancel(): Promise<void>;
  /** Swaps the files and restarts; the app closes when this succeeds. */
  install(): Promise<void>;
}

export interface System {
  /** True inside the desktop shell, where window controls and Git exist. */
  isDesktop: boolean;
  isMac: boolean;
  info(): Promise<AppInfo>;
  /** Looks for Git again, after the user installed it. */
  detectGit(): Promise<GitInfo>;
  /** Removes a project from the list. Its files are not touched. */
  forgetRepository(path: string): Promise<void>;
  /** Creates (or reuses an empty) folder `name` inside a picked folder. */
  createFolder(folder: string, name: string): Promise<string>;
  /** Folders dropped on the window; "" when something else was dropped. */
  onFolderDrop(handler: (folder: string) => void): void;
  recentRepositories(): Promise<string[]>;
  openRepository(path: string): Promise<string>;
  /**
   * Adds the folder Git last refused (owned by another account) to Kekenik's
   * safe folders and opens it. Confirmed by a native dialog; `null` if declined.
   */
  trustFolder(): Promise<string | null>;
  /** Native picker for the folder to create or download a project into. */
  pickFolder(): Promise<string | null>;
  /** Opens a project just created in (or directly below) a picked folder. */
  adoptRepository(folder: string, name: string | null): Promise<string>;
  security(repository: string): Promise<Security>;
  /** Granting trust is confirmed by a native dialog. */
  setTrust(repository: string, trusted: boolean): Promise<Security>;
  openDataFolder(): Promise<void>;
  /** Opens the computer's own terminal in the project folder. */
  openTerminal(repository: string): Promise<void>;
  /** Opens a github.com page in the browser. */
  openWeb(url: string): Promise<void>;
  /** The preferred editor; `null` means automatic. Picked in a native dialog. */
  updater: Updater;
  editor: {
    get(): Promise<string | null>;
    pick(): Promise<string | null>;
    clear(): Promise<void>;
  };
  /** Opens a project file in an editor, or selects it in the file manager. */
  showFile(repository: string, path: string, reveal: boolean): Promise<void>;
  /**
   * Calls `onChange` for every change in the project, until another project is
   * watched. The caller debounces.
   */
  watch(repository: string, onChange: () => void): Promise<void>;
  identity: {
    load(): Promise<Identity>;
    /** What this computer's own Git uses, for a one-time copy. */
    detect(): Promise<Identity>;
    save(identity: Identity): Promise<void>;
  };
  /** The GitHub token. It can be stored but never read back. */
  token: {
    status(): Promise<TokenStatus>;
    save(token: string, mode: TokenMode, passphrase: string): Promise<TokenStatus>;
    unlock(passphrase: string): Promise<TokenStatus>;
    forget(): Promise<TokenStatus>;
  };
  window: {
    minimize(): Promise<void>;
    toggleMaximize(): Promise<void>;
    close(): Promise<void>;
  };
}

export interface Platform {
  git: GitRunner;
  files: RepoFiles;
  storage: Storage;
  system: System;
  github: GitHubTransport;
}

/** Shape of errors thrown by platform implementations. */
export interface PlatformError {
  code: string;
  detail: string;
}
