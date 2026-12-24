import { defaultRemote } from "@/git/workflows";
import type { RepositorySnapshot } from "@/git/types";

/** What the single sync button does right now. */
export type SyncKind =
  "publish-repo" | "publish-branch" | "fetch" | "pull" | "push" | "sync" | "none";

export interface SyncState {
  kind: SyncKind;
  ahead: number;
  behind: number;
  remote: string | null;
}

export function syncState(repository: RepositorySnapshot): SyncState {
  const { ahead, behind, branch, upstream, head, remotes } = repository;
  const state = { ahead, behind, remote: defaultRemote(repository) };
  if (remotes.length === 0) return { ...state, kind: "publish-repo" };
  // Detached, or before the first commit: only looking is possible.
  if (!branch || head === null) return { ...state, kind: "fetch" };
  if (!upstream) return { ...state, kind: "publish-branch" };
  if (ahead > 0 && behind > 0) return { ...state, kind: "sync" };
  if (behind > 0) return { ...state, kind: "pull" };
  if (ahead > 0) return { ...state, kind: "push" };
  return { ...state, kind: "fetch" };
}
