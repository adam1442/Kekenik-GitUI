/** Branch and tag actions: each reports the result and offers a way back. */
import { createElement } from "react";
import { Undo2 } from "lucide-react";
import { notify } from "@/components/toasts";
import { perform, undoFor } from "@/features/changes/operations";
import { network } from "@/features/sync/operations";
import {
  checkoutRemoteBranch,
  createBranch,
  createTag,
  deleteBranch,
  deleteRemoteBranch,
  deleteRemoteTag,
  deleteTag,
  merge,
  pushTag,
  renameBranch,
  restoreRecoveryPoint,
  switchBranch,
  switchToCommit,
  GitError,
  reset,
  status,
  type RecoveryPoint,
  type Ref,
  type Repo,
} from "@/git";
import { t } from "@/i18n/en";
import { askToConfirm } from "@/stores/confirm";
import { useApp } from "@/stores/app";
import { MergeSummary } from "./MergeSummary";

const words = t.branches;

/** `origin/feature/x` → remote `origin`, branch `feature/x`. */
export function splitRemote(name: string, remotes: string[]) {
  const remote =
    [...remotes]
      .sort((a, b) => b.length - a.length)
      .find((r) => name.startsWith(`${r}/`)) ?? name.split("/")[0]!;
  return { remote, branch: name.slice(remote.length + 1) };
}

export function switchTo(ref: Ref) {
  return perform(async (repo) => {
    let name = ref.name;
    if (ref.type === "remote") {
      const { repository } = useApp.getState();
      name = splitRemote(ref.name, repository!.remotes).branch;
      if (!repository!.branches.includes(name)) {
        await checkoutRemoteBranch(repo, ref.name, name);
      } else await switchBranch(repo, name);
    } else await switchBranch(repo, name);
    notify({ kind: "success", title: words.switched(name) });
  });
}

export const lookAt = (ref: Ref) => perform((repo) => switchToCommit(repo, ref.oid));

export const newBranch = (name: string, start?: string) =>
  perform(async (repo) => {
    await createBranch(repo, name, { start });
    notify({ kind: "success", title: words.created(name) });
    return true;
  });

export const rename = (from: string, to: string) =>
  perform(async (repo) => {
    await renameBranch(repo, from, to);
    notify({ kind: "success", title: words.renamed(to) });
    return true;
  });

const undo = (repo: Repo, point: RecoveryPoint, name: string) => [
  {
    label: t.work.undo,
    icon: Undo2,
    run: () => void perform(() => restoreRecoveryPoint(repo, point, name)),
  },
];

export const removeBranch = (name: string, force: boolean) =>
  perform(async (repo) => {
    const point = await deleteBranch(repo, name, { force });
    notify({
      kind: "info",
      title: words.deleted(name),
      actions: undo(repo, point, name),
    });
  });

export function removeRemoteBranch(ref: Ref) {
  const { remote, branch } = splitRemote(ref.name, useApp.getState().repository!.remotes);
  return network(t.tags.deleting, ref.name, async (repo, options) => {
    const point = await deleteRemoteBranch(repo, remote, branch, options);
    return {
      title: words.deleted(ref.name),
      // Restoring creates a local branch, which can then be published again.
      actions: point ? undo(repo, point, branch) : undefined,
    };
  });
}

/** Always asks first: this is also where drag and drop ends. */
export function confirmMerge(from: string, into: string) {
  const current = useApp.getState().repository?.branch;
  askToConfirm({
    title: t.mergeDialog.title(from, into),
    description: into === current ? undefined : t.mergeDialog.switches(into),
    body: createElement(MergeSummary, { from, into }),
    confirm: t.mergeDialog.confirm,
    onConfirm: () => void runMerge(from, into),
  });
}

export const runMerge = (from: string, into: string) =>
  perform(async (repo) => {
    if (into !== useApp.getState().repository?.branch) await switchBranch(repo, into);
    const { result, recovery } = await merge(repo, from);
    if (result === "conflicts") {
      useApp.getState().setView("changes");
      return;
    }
    if (result === "up-to-date") {
      notify({ kind: "info", title: t.mergeDialog.upToDateDone });
      return;
    }
    const after = (await status(repo)).head;
    notify({
      kind: "success",
      title: t.mergeDialog.done(from, into),
      body: t.mergeDialog.doneBody,
      actions: recovery
        ? [
            {
              label: t.work.undo,
              icon: Undo2,
              run: () => void perform((r) => undoMerge(r, recovery, into, after)),
            },
          ]
        : undefined,
    });
  });

/** Moves the branch back, only if nothing happened since the merge. */
async function undoMerge(
  repo: Repo,
  point: RecoveryPoint,
  branch: string,
  merged: string | null | undefined,
) {
  const now = await status(repo);
  if (now.changes.some((c) => c.kind !== "untracked")) {
    throw new GitError("dirty-tree", "", ["save-changes"]);
  }
  if (now.branch !== branch || now.head !== merged) throw new GitError("not-found");
  await reset(repo, point.oid, "hard");
}

export const newTag = (name: string, message: string) =>
  perform(async (repo) => {
    await createTag(repo, name, { message });
    notify({ kind: "success", title: t.commitActions.tagged(name) });
    return true;
  });

export const removeTag = (name: string) =>
  perform(async (repo) => {
    const point = await deleteTag(repo, name);
    notify({ kind: "info", title: t.tags.deleted(name), actions: undoFor(repo, point) });
  });

export const uploadTag = (remote: string, name: string) =>
  network(t.tags.pushing(name), remote, async (repo, options) => {
    await pushTag(repo, remote, name, options);
    return { title: t.tags.pushed(name) };
  });

export const removeRemoteTag = (remote: string, name: string) =>
  network(t.tags.deleting, name, async (repo, options) => {
    await deleteRemoteTag(repo, remote, name, options);
    return { title: t.tags.deleted(name) };
  });
