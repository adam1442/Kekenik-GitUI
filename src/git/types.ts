export type ChangeKind =
  "added" | "modified" | "deleted" | "renamed" | "untracked" | "conflicted";

export interface FileChange {
  path: string;
  kind: ChangeKind;
  originalPath?: string;
}

export interface Status {
  /** `null` when HEAD is detached. */
  branch: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  changes: FileChange[];
}

export interface RepositorySnapshot extends Status {
  path: string;
  name: string;
  branches: string[];
  remotes: string[];
}
