import type { GitRunner, RepoFiles } from "@/platform/types";

/** Where git runs. */
export interface GitContext {
  git: GitRunner;
  path: string;
}

/** An opened repository, as taken by every operation of the engine. */
export interface Repo extends GitContext {
  files: RepoFiles;
}

export type ChangeKind =
  "added" | "modified" | "deleted" | "renamed" | "untracked" | "conflicted";

export type ConflictType =
  | "both-modified"
  | "both-added"
  | "both-deleted"
  | "added-by-us"
  | "added-by-them"
  | "deleted-by-us"
  | "deleted-by-them";

export interface FileChange {
  path: string;
  kind: ChangeKind;
  originalPath?: string;
  /** What is staged for the next commit, if anything. */
  staged?: ChangeKind;
  /** What differs from the staged version, if anything. */
  unstaged?: ChangeKind;
  conflict?: ConflictType;
  /** Set for executables (`100755`) and links (`120000`). */
  mode?: string;
  submodule?: { commitChanged: boolean; modified: boolean; untracked: boolean };
}

export interface Status {
  /** `null` when HEAD is detached. */
  branch: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  changes: FileChange[];
  /** `null` before the first commit. */
  head?: string | null;
}

export interface RepositorySnapshot extends Status {
  path: string;
  name: string;
  branches: string[];
  remotes: string[];
}

export interface Commit {
  oid: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  authorDate: string;
  committerName: string;
  committerDate: string;
  /** Full ref names pointing here, for example `refs/heads/main`. */
  refs: string[];
  subject: string;
  body: string;
}

export interface CommitFile {
  path: string;
  originalPath?: string;
  kind: Exclude<ChangeKind, "untracked">;
}

export interface Ref {
  name: string;
  fullName: string;
  type: "branch" | "remote" | "tag";
  /** The commit (annotated tags are followed). */
  oid: string;
  upstream: string | null;
  ahead: number;
  behind: number;
  /** The upstream branch no longer exists. */
  gone: boolean;
  current: boolean;
  date: string;
  subject: string;
  annotated: boolean;
}

export interface Remote {
  name: string;
  url: string;
  pushUrl: string | null;
}

export interface Stash {
  /** `stash@{n}`; positions shift when entries are removed. */
  selector: string;
  oid: string;
  message: string;
  date: string;
}

export interface ReflogEntry {
  oid: string;
  selector: string;
  message: string;
  date: string;
}

export interface BlameLine {
  oid: string;
  author: string;
  authorTime: number;
  summary: string;
  line: number;
  text: string;
}

export interface Submodule {
  path: string;
  /** The commit recorded by the project. */
  oid: string;
  commitChanged: boolean;
  modified: boolean;
  untracked: boolean;
}

export type Operation = "merge" | "rebase" | "cherry-pick" | "revert";
