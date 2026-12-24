import type { RepositorySnapshot } from "@/git/types";
import { t } from "@/i18n/en";

export type NextStepAction = "open" | "changes" | "fetch" | "publish";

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
  if (gitMissing) return { id: "git-missing", ...copy.gitMissing };
  if (!repository) {
    if (!canOpen) return null;
    const { title, body, action } = copy.open;
    return { id: "open", title, body, action: { kind: "open", label: action } };
  }
  const { changes, behind, ahead, remotes } = repository;
  const conflicts = changes.filter((c) => c.kind === "conflicted").length;
  if (conflicts > 0) {
    const { title, body, action } = copy.conflicts;
    return {
      id: "conflicts",
      title: title(conflicts),
      body,
      action: { kind: "changes", label: action },
    };
  }
  if (changes.length > 0) {
    const { title, body, action } = copy.changes;
    return {
      id: "changes",
      title: title(changes.length),
      body,
      action: { kind: "changes", label: action },
    };
  }
  if (behind > 0) {
    return { id: "behind", title: copy.behind.title(behind), body: copy.behind.body };
  }
  if (ahead > 0) {
    return { id: "ahead", title: copy.ahead.title(ahead), body: copy.ahead.body };
  }
  if (remotes.length > 0) {
    const { title, body, action } = copy.clean;
    return { id: "clean", title, body, action: { kind: "fetch", label: action } };
  }
  const { title, body, action } = copy.idle;
  return {
    id: "idle",
    title,
    body,
    action: canOpen ? { kind: "publish", label: action } : undefined,
  };
}
