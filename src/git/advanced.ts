/** Engine for the advanced tools: tidy commits, compare, ignore rules, LFS. */
import * as args from "./args";
import { GitError } from "./errors";
import { output, resolve, run } from "./exec";
import { log } from "./history";
import { parseNul, parseStatus } from "./parse";
import { backupHead, type RecoveryPoint } from "./recovery";
import type { Commit, CommitFile, GitContext, Repo } from "./types";

export type RebaseAction = "pick" | "reword" | "squash" | "drop";

export interface RebaseStep {
  oid: string;
  action: RebaseAction;
  /** New message for `reword`, or the combined message for `squash`. */
  message?: string;
}

const RANGE_LIMIT = 100;

/** Commits after `base` up to HEAD, oldest first. */
export async function rebaseRange(repo: GitContext, base: string): Promise<Commit[]> {
  const page = await log(repo, {
    revisions: [`${args.safe(base)}..HEAD`],
    limit: RANGE_LIMIT,
  });
  if (page.hasMore) throw new GitError("rebase-too-long");
  return page.commits.reverse();
}

export const messageOf = (commit: Pick<Commit, "subject" | "body">) =>
  commit.body.trim() ? `${commit.subject}\n\n${commit.body.trim()}` : commit.subject;

/** Problems that make a plan impossible; `null` when it can run. */
export function planProblem(
  steps: readonly RebaseStep[],
): "squash-first" | "empty-message" | null {
  const first = steps.find((step) => step.action !== "drop");
  if (first?.action === "squash") return "squash-first";
  const blank = steps.some(
    (step) =>
      (step.action === "reword" || step.action === "squash") &&
      step.message !== undefined &&
      !step.message.trim(),
  );
  return blank ? "empty-message" : null;
}

/**
 * Rewrites `base..HEAD` as planned by replaying the commits on a detached HEAD.
 * The branch only moves once every step succeeded, so a failure changes
 * nothing. Returns the recovery point holding the old history.
 */
export async function interactiveRebase(
  repo: Repo,
  base: string,
  steps: readonly RebaseStep[],
): Promise<RecoveryPoint | null> {
  const status = parseStatus(await output(repo, args.statusArgs()));
  const branch = status.branch;
  if (!branch) throw new GitError("detached-head");
  if (status.changes.some((change) => change.kind !== "untracked")) {
    throw new GitError("dirty-tree");
  }
  const range = await rebaseRange(repo, base);
  if (range.some((commit) => commit.parents.length !== 1)) {
    throw new GitError("rebase-merges");
  }
  const known = new Set(range.map((commit) => commit.oid));
  if (steps.length !== range.length || !steps.every((step) => known.delete(step.oid))) {
    throw new GitError("rebase-changed");
  }
  const problem = planProblem(steps);
  if (problem) throw new GitError("rebase-plan", problem);

  // Commits that stay exactly as they are keep their ids.
  let kept = 0;
  while (
    kept < steps.length &&
    steps[kept]!.action === "pick" &&
    steps[kept]!.oid === range[kept]!.oid
  ) {
    kept++;
  }
  if (kept === steps.length) return null;
  const start = kept ? range[kept - 1]!.oid : await resolve(repo, base);
  if (!start) throw new GitError("rebase-changed");

  const point = await backupHead(repo, "rebase");
  await output(repo, args.switchDetachArgs(start));
  try {
    for (const step of steps.slice(kept)) {
      if (step.action === "drop") continue;
      if (step.action === "squash") {
        const previous = await log(repo, { limit: 1, revisions: ["HEAD"] });
        const own = range.find((commit) => commit.oid === step.oid)!;
        const message =
          step.message ?? `${messageOf(previous.commits[0]!)}\n\n${messageOf(own)}`;
        await output(repo, args.cherryPickNoCommitArgs(step.oid));
        await output(repo, args.commitArgs({ amend: true }), { stdin: message });
        continue;
      }
      await output(repo, args.cherryPickArgs([step.oid]));
      if (step.action === "reword" && step.message !== undefined) {
        await output(repo, args.commitArgs({ amend: true }), { stdin: step.message });
      }
    }
    await output(repo, ["branch", "--force", args.safe(branch), "HEAD"]);
  } catch (error) {
    // Nothing was uncommitted before, so putting the files back loses nothing.
    await run(repo, args.sequenceArgs("cherry-pick", "abort"));
    await run(repo, args.resetArgs("hard", "HEAD"));
    await output(repo, args.switchArgs(branch));
    // A missing name or a busy repository has its own explanation and fix.
    if (error instanceof GitError && ["identity", "lock"].includes(error.code)) {
      throw error;
    }
    const detail = error instanceof GitError ? error.detail : String(error);
    throw new GitError("rebase-failed", detail);
  }
  await output(repo, args.switchArgs(branch));
  return point;
}

/** Whether a server already has this commit; rewriting it affects other people. */
export async function isOnServer(repo: GitContext, oid: string): Promise<boolean> {
  return (await output(repo, args.containsArgs(oid))).trim() !== "";
}

export interface Comparison {
  /** Commits only in `from`. */
  onlyFrom: Commit[];
  /** Commits only in `to`. */
  onlyTo: Commit[];
  /** What `to` changed since the two split. */
  files: CommitFile[];
  truncated: boolean;
}

export async function compare(
  repo: GitContext,
  from: string,
  to: string,
): Promise<Comparison> {
  const only = (a: string, b: string) =>
    log(repo, { revisions: [`${args.safe(a)}..${args.safe(b)}`], limit: 100 });
  const [onlyFrom, onlyTo] = [await only(to, from), await only(from, to)];
  const fields = parseNul(
    await output(repo, args.nameStatusArgs({ from: `${from}...${to}` })),
  );
  const kinds: Record<string, CommitFile["kind"]> = {
    A: "added",
    D: "deleted",
    R: "renamed",
    C: "added",
  };
  const files: CommitFile[] = [];
  for (let i = 0; i < fields.length;) {
    const code = fields[i++]![0]!;
    const originalPath = code === "R" || code === "C" ? fields[i++] : undefined;
    files.push({ path: fields[i++]!, originalPath, kind: kinds[code] ?? "modified" });
  }
  return {
    onlyFrom: onlyFrom.commits,
    onlyTo: onlyTo.commits,
    files,
    truncated: onlyFrom.hasMore || onlyTo.hasMore,
  };
}

/** A work tree file that may not exist yet. */
export async function readOptional(repo: Repo, path: string): Promise<string | null> {
  try {
    return (await repo.files.read(repo.path, path)).text;
  } catch (error) {
    const { code, detail } = error as { code?: string; detail?: string };
    if (/not.?found|ENOENT|no such|os error [23]\b/i.test(`${code} ${detail}`)) return "";
    throw error;
  }
}

/** Patterns that `.gitattributes` hands to Git LFS. */
export const lfsPatterns = (attributes: string): string[] =>
  attributes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => !line.startsWith("#") && /(^|\s)filter=lfs(\s|$)/.test(line))
    .map((line) => line.split(/\s+/)[0]!);

/** Whether a file holds only the LFS placeholder instead of its real content. */
export const isLfsPointer = (text: string) =>
  text.startsWith("version https://git-lfs.github.com/spec/");
