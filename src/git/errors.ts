import type { GitResult, PlatformError } from "@/platform/types";
import { redact } from "./redact";

/** Buttons the UI can offer; labels live in `i18n/en.ts` under `gitFixes`. */
export type FixAction =
  | "sign-in"
  | "set-identity"
  | "get-changes"
  | "merge-remote"
  | "rebase-on-remote"
  | "resolve-conflicts"
  | "abort-operation"
  | "save-changes"
  | "commit-changes"
  | "retry"
  | "force-delete"
  | "publish-branch"
  | "choose-folder"
  | "skip-commit";

/** First match wins, so the more specific causes come first. */
const RULES: [code: string, pattern: RegExp, fixes: FixAction[]][] = [
  [
    "identity",
    /Please tell me who you are|unable to auto-detect email|empty ident name/i,
    ["set-identity"],
  ],
  ["unsafe-directory", /dubious ownership/, ["choose-folder"]],
  ["lock", /\.lock': File exists|Another git process seems to be running/, ["retry"]],
  [
    "large-file",
    /GH001|exceeds GitHub's file size limit|Large files detected|pack exceeds maximum/i,
    [],
  ],
  ["stale-lease", /stale info/, ["get-changes"]],
  [
    "auth",
    /Authentication failed|could not read (Username|Password)|Permission denied \(publickey|terminal prompts disabled|returned error: 40[13]|Invalid username or|Repository not found|Host key verification failed/i,
    ["sign-in"],
  ],
  ["remote-not-found", /does not appear to be a git repository/, []],
  [
    "offline",
    /Could not resolve host|Failed to connect|Connection (timed out|refused)|Network is unreachable|Could not read from remote repository|unable to access/i,
    ["retry"],
  ],
  [
    "diverged",
    /Not possible to fast-forward|divergent branches/i,
    ["merge-remote", "rebase-on-remote"],
  ],
  ["remote-rejected", /\[remote rejected\]/, []],
  [
    "push-rejected",
    /\[rejected\]|non-fast-forward|fetch first|failed to push some refs/,
    ["get-changes"],
  ],
  [
    "dirty-tree",
    /would be overwritten|commit your changes or stash|You have unstaged changes|index contains uncommitted|contains uncommitted changes/i,
    ["commit-changes", "save-changes"],
  ],
  [
    "conflicts",
    /CONFLICT \(|Automatic merge failed|could not (apply|revert)|resolve your current index|needs merge|unmerged (files|paths|entries)|after resolving the conflicts/i,
    ["resolve-conflicts", "abort-operation"],
  ],
  [
    "empty-commit",
    /cherry-pick is now empty|previous cherry-pick is now empty/,
    ["skip-commit", "abort-operation"],
  ],
  ["merge-commit", /is a merge but no -m option/, []],
  ["not-merged", /is not fully merged/, ["force-delete"]],
  ["unrelated-histories", /refusing to merge unrelated histories/, []],
  ["already-exists", /already exists/, []],
  [
    "nothing-to-commit",
    /nothing to commit|nothing added to commit|no changes added to commit/,
    [],
  ],
  [
    "no-upstream",
    /no upstream configured|no tracking information|has no upstream/i,
    ["publish-branch"],
  ],
  ["invalid-name", /is not a valid|not a valid (branch|ref|tag|object) name/i, []],
  [
    "not-found",
    /invalid reference|unknown revision|not something we can merge|did not match any|bad revision/,
    [],
  ],
  ["not-a-repository", /not a git repository/i, ["choose-folder"]],
];

export class GitError extends Error implements PlatformError {
  /** Raw output with secrets removed. */
  readonly detail: string;
  constructor(
    readonly code: string,
    detail = "",
    readonly fixes: FixAction[] = [],
  ) {
    super(code);
    this.name = "GitError";
    this.detail = redact(detail);
  }
}

/** Turns the output of a failed git command into a typed error. */
export function classify(result: Pick<GitResult, "stdout" | "stderr">): GitError {
  // Conflicts and porcelain push results are reported on stdout.
  const text = `${result.stderr}\n${result.stdout}`.trim();
  const rule = RULES.find(([, pattern]) => pattern.test(text));
  return rule
    ? new GitError(rule[0], text, rule[2])
    : new GitError("git-failed", text, ["retry"]);
}
