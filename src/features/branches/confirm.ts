/** The question asked before a branch is removed. */
import { currentRepo, errorToast } from "@/features/changes/operations";
import { isProtectedName } from "@/git/overview";
import { aheadBehind } from "@/git/sync";
import type { Ref } from "@/git/types";
import { t } from "@/i18n/en";
import { askToConfirm } from "@/stores/confirm";
import { useApp } from "@/stores/app";
import { removeBranch, removeRemoteBranch, splitRemote } from "./actions";

const words = t.branches;

/** Counts again at the moment of asking, so the warning is current. */
export async function confirmDelete(branch: Ref) {
  const repo = currentRepo();
  const { repository } = useApp.getState();
  if (!repo || !repository) return;
  let unmerged: number;
  try {
    unmerged = (await aheadBehind(repo, "HEAD", branch.fullName)).behind;
  } catch (error) {
    errorToast(error);
    return;
  }
  const remote = branch.type === "remote";
  const shortName = remote
    ? splitRemote(branch.name, repository.remotes).branch
    : branch.name;
  const lines = [
    remote ? words.delete.remote : words.delete.local,
    unmerged ? words.delete.unmerged(unmerged, repository.branch ?? words.detached) : "",
    isProtectedName(shortName) ? words.protectedHint : "",
  ];
  askToConfirm({
    title: words.delete.confirmTitle(branch.name),
    description: lines.filter(Boolean).join(" "),
    confirm: words.delete.button(branch.name),
    danger: true,
    onConfirm: () =>
      void (remote
        ? removeRemoteBranch(branch)
        : removeBranch(branch.name, unmerged > 0)),
  });
}
