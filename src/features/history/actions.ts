/** The actions on a commit. Each reports what happened and how to undo it. */
import { Undo2 } from "lucide-react";
import { toast } from "sonner";
import { notify } from "@/components/toasts";
import { perform } from "@/features/changes/operations";
import {
  abortOperation,
  cherryPick,
  createBranch,
  createTag,
  GitError,
  reset,
  restoreRecoveryPoint,
  revert,
  type Outcome,
  type Repo,
} from "@/git";
import { output, resolve } from "@/git/exec";
import { statusArgs } from "@/git/args";
import { parseStatus } from "@/git/parse";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";

export type ResetMode = "soft" | "mixed" | "hard";

const words = t.commitActions;

export function copyHash(oid: string) {
  void navigator.clipboard.writeText(oid).then(() => toast.success(t.inspector.copied));
}

export const branchFrom = (oid: string, name: string, switchTo: boolean) =>
  perform(async (repo) => {
    await createBranch(repo, name, { start: oid, switchTo });
    notify({ kind: "success", title: words.branched(name) });
    return true;
  });

export const tagCommit = (oid: string, name: string, message: string) =>
  perform(async (repo) => {
    await createTag(repo, name, { target: oid, message });
    notify({ kind: "success", title: words.tagged(name) });
    return true;
  });

function report(repo: Repo, outcome: Outcome, done: string) {
  if (outcome.result !== "conflicts") {
    notify({ kind: "success", title: done });
    return;
  }
  notify({
    kind: "error",
    title: words.conflicts,
    body: words.conflictsBody,
    actions: [
      {
        label: words.abort,
        icon: Undo2,
        run: () => void perform(() => abortOperation(repo)),
      },
    ],
  });
  useApp.getState().setView("changes");
}

/** `merge` commits are compared with their first parent. */
export const revertCommit = (oid: string, merge: boolean) =>
  perform(async (repo) => {
    report(repo, await revert(repo, [oid], merge ? 1 : undefined), words.reverted);
  });

export const cherryPickCommit = (oid: string, merge: boolean) =>
  perform(async (repo) => {
    report(repo, await cherryPick(repo, [oid], merge ? 1 : undefined), words.picked);
  });

export const resetTo = (oid: string, mode: ResetMode) =>
  perform(async (repo) => {
    const { head, files } = await reset(repo, oid, mode);
    notify({
      kind: "success",
      title: words.resetDone,
      actions: head
        ? [
            {
              label: t.work.undo,
              icon: Undo2,
              run: () =>
                void perform(async () => {
                  // Going back must not overwrite anything done since.
                  const moved = (await resolve(repo, "HEAD")) !== oid;
                  const edited =
                    mode === "hard" &&
                    parseStatus(await output(repo, statusArgs())).changes.some(
                      (c) => c.kind !== "untracked",
                    );
                  if (moved || edited) {
                    throw new GitError("io", words.resetUndoBlocked);
                  }
                  await reset(repo, head.oid, mode);
                  if (files) await restoreRecoveryPoint(repo, files);
                }),
            },
          ]
        : [],
    });
  });
