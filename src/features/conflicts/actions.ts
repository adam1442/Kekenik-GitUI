/** Finishing, leaving and resolving a paused operation. */
import { notify } from "@/components/toasts";
import {
  errorToast,
  perform,
  registerFixes,
  undoFor,
} from "@/features/changes/operations";
import {
  continueOperation,
  GitError,
  markResolved,
  resolveWithText,
  skipCommit,
  takeSide,
  type Outcome,
} from "@/git";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";

function report({ result }: Outcome) {
  notify(
    result === "conflicts"
      ? { kind: "info", title: t.conflicts.nextCommit }
      : { kind: "success", title: t.conflicts.completed },
  );
}

export const complete = () =>
  perform(async (repo) => report(await continueOperation(repo)));

export const skip = () => perform(async (repo) => report(await skipCommit(repo)));

export const keepSide = (path: string, side: "ours" | "theirs") =>
  perform(async (repo) => {
    const point = await takeSide(repo, path, side);
    notify({ kind: "info", title: t.conflicts.resolved, actions: undoFor(repo, point) });
    return true;
  });

/** Saves the edited result, unless the file changed on disk in the meantime. */
export const saveResolution = (path: string, loaded: string, text: string) =>
  perform(async (repo) => {
    const disk = await repo.files.read(repo.path, path);
    if (disk.text !== loaded) throw new GitError("changed-on-disk", path);
    await resolveWithText(repo, path, text);
    return true;
  });

/** For files fixed outside Kekenik. */
export const markAsIs = (path: string, force = false) =>
  perform(async (repo) => {
    await markResolved(repo, path, { force });
    return true;
  });

export function openInEditor(path: string) {
  const { platform, repository } = useApp.getState();
  if (!platform || !repository) return;
  void platform.system
    .showFile(repository.path, path, false)
    .catch((error: unknown) => errorToast(error));
}

registerFixes({
  "skip-commit": () => void skip(),
  "resolve-conflicts": () => useApp.getState().setView("changes"),
});
