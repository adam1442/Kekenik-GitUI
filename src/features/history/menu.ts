/** What can be done with a commit; shared by the inspector, menus and palette. */
import {
  CherryIcon,
  Copy,
  GitBranchPlus,
  RotateCcw,
  Tag,
  Undo2,
  type LucideIcon,
  GitCompare,
  ListOrdered,
} from "lucide-react";
import { openTool } from "@/stores/tools";
import { create } from "zustand";
import type { Commit } from "@/git";
import type { GraphRow } from "@/git/graph";
import { t } from "@/i18n/en";
import { copyHash } from "./actions";

export type CommitDialog = "branch" | "tag" | "revert" | "cherry-pick" | "reset";

export const useCommitDialog = create<{
  dialog: { kind: CommitDialog; commit: Commit } | null;
  open(kind: CommitDialog, commit: Commit): void;
  close(): void;
}>()((set) => ({
  dialog: null,
  open: (kind, commit) => set({ dialog: { kind, commit } }),
  close: () => set({ dialog: null }),
}));

export interface CommitMenuItem {
  id: CommitDialog | "copy" | "tidy" | "compare";
  label: string;
  hint: string;
  icon: LucideIcon;
  run: () => void;
}

/**
 * Whether the checked-out commit descends from `oid`. Everything between the
 * two is listed above `oid`, so the loaded rows are enough to tell.
 * `null` when the checked-out commit is not in the list.
 */
export function inCurrentBranch(
  rows: readonly GraphRow<Commit>[],
  head: string | null | undefined,
  oid: string,
): boolean | null {
  const reached = new Set<string>();
  let found = false;
  for (const { commit } of rows) {
    if (commit.oid === head) {
      found = true;
      reached.add(commit.oid);
    }
    if (!reached.has(commit.oid)) continue;
    if (commit.oid === oid) return true;
    commit.parents.forEach((parent) => reached.add(parent));
  }
  return found ? false : null;
}

export function commitMenu(commit: Commit, contained: boolean | null): CommitMenuItem[] {
  const words = t.commitActions;
  const open = (kind: CommitDialog) => () =>
    useCommitDialog.getState().open(kind, commit);
  const items: (CommitMenuItem | false)[] = [
    {
      id: "branch",
      label: words.branch,
      hint: words.branchHint,
      icon: GitBranchPlus,
      run: open("branch"),
    },
    // Undoing only makes sense for what the branch contains, copying for the rest.
    contained !== false && {
      id: "revert",
      label: words.revert,
      hint: words.revertHint,
      icon: Undo2,
      run: open("revert"),
    },
    contained !== true && {
      id: "cherry-pick",
      label: words.cherryPick,
      hint: words.cherryPickHint,
      icon: CherryIcon,
      run: open("cherry-pick"),
    },
    contained === true && {
      id: "tidy",
      ...t.tools.cards.rebase,
      icon: ListOrdered,
      run: () => openTool("rebase", { revision: commit.oid }),
    },
    {
      id: "compare",
      ...t.tools.cards.compare,
      icon: GitCompare,
      run: () => openTool("compare", { revision: commit.oid }),
    },
    { id: "tag", label: words.tag, hint: words.tagHint, icon: Tag, run: open("tag") },
    {
      id: "reset",
      label: words.reset,
      hint: words.resetHint,
      icon: RotateCcw,
      run: open("reset"),
    },
    {
      id: "copy",
      label: words.copy,
      hint: words.copyHint,
      icon: Copy,
      run: () => copyHash(commit.oid),
    },
  ];
  return items.filter((item) => item !== false);
}
