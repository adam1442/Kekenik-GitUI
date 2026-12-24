import type { RepositorySnapshot } from "@/git/types";
import { t } from "@/i18n/en";
import { syncState } from "./sync-state";

export type NextStepAction =
  | "open"
  | "changes"
  | "commit"
  | "fetch"
  | "pull"
  | "push"
  | "sync"
  | "publish-branch"
  | "publish";

export interface NextStep {
  id: string;
  title: string;
  body: string;
  action?: { kind: NextStepAction; label: string };
}

export function nextStep(input: {
  gitMissing: boolean;
  canOpen: boolean;
  repository: RepositorySnapshot | null;
}): NextStep | null {
  const { gitMissing, canOpen, repository } = input;
  const copy = t.nextStep;
  const step = (
    id: string,
    { title, body, action }: { title: string; body: string; action: string },
    kind: NextStepAction,
  ): NextStep => ({ id, title, body, action: { kind, label: action } });

  if (gitMissing) return { id: "git-missing", ...copy.gitMissing };
  if (!repository) return canOpen ? step("open", copy.open, "open") : null;

  const { changes } = repository;
  const conflicts = changes.filter((c) => c.kind === "conflicted").length;
  if (conflicts > 0) {
    const { title, ...rest } = copy.conflicts;
    return step("conflicts", { ...rest, title: title(conflicts) }, "changes");
  }
  if (changes.length > 0) {
    const staged = changes.filter((c) => c.staged).length;
    if (staged > 0) {
      const { title, ...rest } = copy.commit;
      return step("commit", { ...rest, title: title(staged) }, "commit");
    }
    const { title, ...rest } = copy.changes;
    return step("changes", { ...rest, title: title(changes.length) }, "changes");
  }

  const { kind, ahead, behind } = syncState(repository);
  if (kind === "sync") {
    const { title, ...rest } = copy.diverged;
    return step("diverged", { ...rest, title: title(ahead, behind) }, "sync");
  }
  if (kind === "pull") {
    const { title, ...rest } = copy.behind;
    return step("behind", { ...rest, title: title(behind) }, "pull");
  }
  if (kind === "push") {
    const { title, ...rest } = copy.ahead;
    return step("ahead", { ...rest, title: title(ahead) }, "push");
  }
  if (kind === "publish-branch") {
    return step("publish-branch", copy.publishBranch, "publish-branch");
  }
  if (kind === "publish-repo") {
    if (canOpen) return step("idle", copy.idle, "publish");
    return { id: "idle", title: copy.idle.title, body: copy.idle.body };
  }
  return step("clean", copy.clean, "fetch");
}
