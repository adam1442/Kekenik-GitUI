/** Facts about the open project beyond its status: operations and saved work. */
import { create } from "zustand";
import { useApp } from "@/stores/app";
import { conflictSides, type Sides } from "@/git/conflicts";
import { currentOperation } from "@/git/merge";
import { listStashes } from "@/git/stash";
import type { Operation, Repo, RepositorySnapshot, Stash } from "@/git/types";

/** Unsaved choices in the resolver survive switching between files and screens. */
export const useDrafts = create<
  Record<string, { base: string; text: string } | undefined>
>()(() => ({}));

interface RepoState {
  path: string | null;
  operation: Operation | null;
  sides: Sides | null;
  /** Files that had a conflict since it started, for the progress display. */
  seen: string[];
  stashes: Stash[];
  /** The user looks at the normal Changes screen while conflicts are pending. */
  showChanges: boolean;
  sync(repo: Repo, repository: RepositorySnapshot): Promise<void>;
}

let latest = 0;

export const useRepoState = create<RepoState>()((set, get) => ({
  path: null,
  operation: null,
  sides: null,
  seen: [],
  stashes: [],
  showChanges: false,
  async sync(repo, repository) {
    const request = ++latest;
    const conflicted = repository.changes
      .filter((c) => c.kind === "conflicted")
      .map((c) => c.path);
    // Each part may fail on its own, for example in a folder that just vanished.
    const operation = await currentOperation(repo).catch(() => null);
    const busy = operation !== null || conflicted.length > 0;
    const same = get().path === repo.path && get().operation === operation;
    // Choices belong to one operation; a repeated merge starts clean.
    if (!busy || !same) useDrafts.setState({}, true);
    // Show the right screen at once; the side names take a few more reads.
    if (request === latest) {
      set({
        path: repo.path,
        operation,
        sides: same ? get().sides : null,
        seen: busy ? [...new Set([...(same ? get().seen : []), ...conflicted])] : [],
        showChanges: busy && same ? get().showChanges : false,
      });
    }
    const sides = busy
      ? await conflictSides(repo, operation, repository.branch).catch(() => null)
      : null;
    const stashes = await listStashes(repo).catch(() => []);
    if (request === latest) set({ sides, stashes });
  },
}));

/** A merge, rebase or similar is paused, or files still conflict. */
export function usePendingConflicts(): boolean {
  const repository = useApp((s) => s.repository);
  const operation = useRepoState((s) =>
    s.path === repository?.path ? s.operation : null,
  );
  return Boolean(operation || repository?.changes.some((c) => c.kind === "conflicted"));
}
