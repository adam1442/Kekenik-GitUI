/** Merging, the other multi-step operations, and conflicts. */
import * as args from "./args";
import { status } from "./changes";
import { classify, GitError } from "./errors";
import { output, resolve, run } from "./exec";
import { backupHead, snapshotChanges, type RecoveryPoint } from "./recovery";
import type { ConflictType, Operation, Repo } from "./types";

export interface Outcome {
  /** `conflicts`: the operation is paused until they are resolved. */
  result: "done" | "up-to-date" | "conflicts";
  recovery: RecoveryPoint | null;
}

export async function listConflicts(
  repo: Repo,
): Promise<{ path: string; type: ConflictType }[]> {
  return (await status(repo)).changes
    .filter((c) => c.kind === "conflicted")
    .map((c) => ({ path: c.path, type: c.conflict! }));
}

/** Runs a command that may stop at conflicts. */
export async function integrate(
  repo: Repo,
  command: string[],
  recovery: RecoveryPoint | null = null,
): Promise<Outcome> {
  const before = await resolve(repo, "HEAD");
  const result = await run(repo, command);
  if (result.code !== 0) {
    if ((await listConflicts(repo)).length) return { result: "conflicts", recovery };
    throw classify(result);
  }
  const unchanged =
    before === (await resolve(repo, "HEAD")) &&
    /up[ -]to[ -]date/i.test(result.stdout + result.stderr);
  return { result: unchanged ? "up-to-date" : "done", recovery };
}

export async function merge(
  repo: Repo,
  ref: string,
  style: args.MergeStyle = "default",
): Promise<Outcome> {
  return integrate(repo, args.mergeArgs(ref, style), await backupHead(repo, "merge"));
}

/** The operation waiting to be continued or aborted, if any. */
export async function currentOperation(repo: Repo): Promise<Operation | null> {
  const has = (name: Parameters<Repo["files"]["stateExists"]>[1]) =>
    repo.files.stateExists(repo.path, name);
  if ((await has("rebase-merge")) || (await has("rebase-apply"))) return "rebase";
  if (await has("MERGE_HEAD")) return "merge";
  if (await has("REVERT_HEAD")) return "revert";
  if ((await has("CHERRY_PICK_HEAD")) || (await has("sequencer"))) return "cherry-pick";
  return null;
}

async function requireOperation(repo: Repo): Promise<Operation> {
  const operation = await currentOperation(repo);
  if (!operation) throw new GitError("no-operation");
  return operation;
}

export async function continueOperation(repo: Repo): Promise<Outcome> {
  const operation = await requireOperation(repo);
  if ((await listConflicts(repo)).length) {
    throw new GitError("conflicts", "", ["resolve-conflicts", "abort-operation"]);
  }
  return integrate(repo, args.sequenceArgs(operation, "continue"));
}

/** Drops the commit the operation stopped at and goes on with the rest. */
export async function skipCommit(repo: Repo): Promise<Outcome> {
  const operation = await requireOperation(repo);
  if (operation === "merge") throw new GitError("no-operation");
  const recovery = await snapshotChanges(repo, "skip");
  return integrate(repo, args.sequenceArgs(operation, "skip"), recovery);
}

/** Goes back to how things were; work done while resolving is saved first. */
export async function abortOperation(repo: Repo): Promise<RecoveryPoint | null> {
  const operation = await requireOperation(repo);
  const recovery = await snapshotChanges(repo, `abort-${operation}`);
  await output(repo, args.sequenceArgs(operation, "abort"));
  return recovery;
}

/** Stage numbers present for a conflicted path: 1 base, 2 ours, 3 theirs. */
async function stages(repo: Repo, path: string): Promise<Set<number>> {
  const out = await output(repo, args.unmergedArgs());
  return new Set(
    out
      .split("\0")
      .filter((entry) => entry.slice(entry.indexOf("\t") + 1) === path)
      .map((entry) => Number(entry.slice(0, entry.indexOf("\t")).split(" ")[2])),
  );
}

export interface ConflictVersions {
  /** `null` when that side does not have the file. */
  base: string | null;
  ours: string | null;
  theirs: string | null;
  /** The file as it is now, with conflict markers. */
  current: string | null;
  binary: boolean;
}

/**
 * Note: during a rebase "ours" is the branch being rebased onto and "theirs"
 * is the user's own commit. The UI has to label the sides accordingly.
 */
export async function conflictVersions(
  repo: Repo,
  path: string,
): Promise<ConflictVersions> {
  const present = await stages(repo, path);
  const content = async (stage: 1 | 2 | 3) =>
    present.has(stage)
      ? output(repo, args.stageContentArgs(stage, path))
      : Promise.resolve(null);
  const [base, ours, theirs] = await Promise.all([content(1), content(2), content(3)]);
  const current = await repo.files.read(repo.path, path).catch(() => null);
  const binary =
    current?.binary || [base, ours, theirs].some((text) => text?.includes("\0"));
  return { base, ours, theirs, current: current?.text ?? null, binary: Boolean(binary) };
}

/** Takes one side completely; a side that deleted the file removes it. */
export async function takeSide(
  repo: Repo,
  path: string,
  side: "ours" | "theirs",
): Promise<RecoveryPoint | null> {
  const present = await stages(repo, path);
  if (!present.size) throw new GitError("not-found", path);
  const recovery = await snapshotChanges(repo, "resolve", [path]);
  if (present.has(side === "ours" ? 2 : 3)) {
    await output(repo, args.checkoutSideArgs(side, path));
    await output(repo, args.addArgs(), { stdin: args.stdinPaths([path]) });
  } else {
    await output(repo, args.removeArgs(), { stdin: args.stdinPaths([path]) });
  }
  return recovery;
}

export const hasConflictMarkers = (text: string) => /^(<{7}|>{7})( |\r?$)/m.test(text);

/** Marks a file the user edited as resolved. */
export async function markResolved(repo: Repo, path: string, { force = false } = {}) {
  const content = await repo.files.read(repo.path, path);
  if (!force && content.text !== null && hasConflictMarkers(content.text)) {
    throw new GitError("markers-remain", path, ["resolve-conflicts"]);
  }
  await output(repo, args.addArgs(), { stdin: args.stdinPaths([path]) });
}

export async function resolveWithText(repo: Repo, path: string, text: string) {
  await repo.files.write(repo.path, path, text);
  await output(repo, args.addArgs(), { stdin: args.stdinPaths([path]) });
}
