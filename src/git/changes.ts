import * as args from "./args";
import { GitError } from "./errors";
import { output, resolve } from "./exec";
import { parseStatus } from "./parse";
import { buildPatch, type FileDiff, type Selection } from "./patch";
import { backupHead, snapshotChanges, type RecoveryPoint } from "./recovery";
import type { Repo, Status } from "./types";

export const status = async (repo: Repo): Promise<Status> =>
  parseStatus(await output(repo, args.statusArgs()));

async function withPaths(repo: Repo, command: string[], paths: string[]) {
  // An empty list would mean "everything" to some commands.
  if (paths.length) await output(repo, command, { stdin: args.stdinPaths(paths) });
}

export const stage = (repo: Repo, paths: string[]) =>
  withPaths(repo, args.addArgs(), paths);

export const stageAll = async (repo: Repo) => {
  await output(repo, args.addAllArgs());
};

/** For a renamed file pass both names. */
export async function unstage(repo: Repo, paths: string[]) {
  const born = await resolve(repo, "HEAD");
  await withPaths(
    repo,
    born ? args.restoreArgs({ staged: true }) : args.removeCachedArgs(),
    paths,
  );
}

export async function unstageAll(repo: Repo) {
  const staged = (await status(repo)).changes.filter((c) => c.staged);
  await unstage(
    repo,
    staged.flatMap((c) => (c.originalPath ? [c.path, c.originalPath] : [c.path])),
  );
}

async function applyPatch(
  repo: Repo,
  file: FileDiff,
  selection: Selection[],
  options: { cached?: boolean; reverse?: boolean },
) {
  const patch = buildPatch(file, selection, options);
  if (patch) await output(repo, args.applyArgs(options), { stdin: patch });
}

/** Stages hunks or lines of a diff from `diffUnstaged`. */
export const stageSelection = (repo: Repo, file: FileDiff, selection: Selection[]) =>
  applyPatch(repo, file, selection, { cached: true });

/** Unstages hunks or lines of a diff from `diffStaged`. */
export const unstageSelection = (repo: Repo, file: FileDiff, selection: Selection[]) =>
  applyPatch(repo, file, selection, { cached: true, reverse: true });

/** Throws away hunks or lines of a diff from `diffUnstaged`. */
export async function discardSelection(
  repo: Repo,
  file: FileDiff,
  selection: Selection[],
): Promise<RecoveryPoint | null> {
  const point = await snapshotChanges(repo, "discard", [file.path]);
  await applyPatch(repo, file, selection, { reverse: true });
  return point;
}

/**
 * Throws away changes to whole files. By default staged content is kept; with
 * `includeStaged` the files return to the last commit.
 */
export async function discard(
  repo: Repo,
  paths: string[],
  { includeStaged = false } = {},
): Promise<RecoveryPoint | null> {
  const wanted = new Set(paths);
  const changes = (await status(repo)).changes.filter((c) => wanted.has(c.path));
  if (!changes.length) return null;
  if (changes.some((c) => c.kind === "conflicted")) throw new GitError("conflicts");
  const point = await snapshotChanges(repo, "discard", paths);

  // `add --intent-to-add` leaves an empty index entry: restoring from it would
  // only empty the file, so such a file is treated as untracked.
  const intended = changes
    .filter((c) => c.unstaged === "added" && !c.staged)
    .map((c) => c.path);
  await withPaths(repo, args.removeCachedArgs(), intended);
  const untracked = [
    ...intended,
    ...changes.filter((c) => c.kind === "untracked").map((c) => c.path),
  ];
  // Small batches stay below the command line limit of Windows.
  for (let i = 0; i < untracked.length; i += 50) {
    await output(repo, args.cleanArgs(untracked.slice(i, i + 50)));
  }
  const tracked = changes.filter(
    (c) => c.kind !== "untracked" && !intended.includes(c.path),
  );
  if (!includeStaged) {
    await withPaths(
      repo,
      args.restoreArgs({ worktree: true }),
      tracked.filter((c) => c.unstaged).map((c) => c.path),
    );
    return point;
  }
  // Files the last commit does not have are removed, the others restored.
  const isNew = (c: (typeof tracked)[number]) =>
    c.staged === "added" || c.staged === "renamed";
  await withPaths(
    repo,
    args.removeArgs(),
    tracked.filter(isNew).map((c) => c.path),
  );
  await withPaths(
    repo,
    args.restoreArgs({ source: "HEAD", staged: true, worktree: true }),
    tracked.flatMap((c) =>
      c.originalPath ? [c.originalPath] : isNew(c) ? [] : [c.path],
    ),
  );
  return point;
}

export async function commit(
  repo: Repo,
  message: string,
  { amend = false } = {},
): Promise<{ oid: string; recovery: RecoveryPoint | null }> {
  if (!message.trim() && !amend) throw new GitError("empty-message");
  const recovery = amend ? await backupHead(repo, "amend") : null;
  const keepMessage = !message.trim();
  await output(
    repo,
    args.commitArgs({ amend, keepMessage }),
    keepMessage ? undefined : { stdin: message },
  );
  return { oid: (await resolve(repo, "HEAD"))!, recovery };
}

/** Whether a server already has the commit, as far as the last fetch knows. */
export async function isPublished(repo: Repo, oid = "HEAD"): Promise<boolean> {
  const full = await resolve(repo, oid);
  return Boolean(full && (await output(repo, args.containsArgs(full))).trim());
}

/** Removes the last commit; its changes stay staged. */
export async function undoLastCommit(
  repo: Repo,
): Promise<{ recovery: RecoveryPoint; wasPublished: boolean }> {
  const head = await resolve(repo, "HEAD");
  if (!head) throw new GitError("no-commits");
  const wasPublished = await isPublished(repo, head);
  const recovery = (await backupHead(repo, "undo-commit"))!;
  if (await resolve(repo, "HEAD~1")) {
    await output(repo, args.resetArgs("soft", "HEAD~1"));
  } else {
    // The first commit has no parent: make the branch unborn again.
    await output(repo, args.deleteRefArgs("HEAD"));
  }
  return { recovery, wasPublished };
}

/** Puts the branch back where it was before an amend; files stay staged. */
export async function undoAmend(repo: Repo, point: RecoveryPoint): Promise<void> {
  await output(repo, args.resetArgs("soft", point.oid));
}
