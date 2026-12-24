/**
 * Recovery points under `refs/kekenik/backup/`. Uncommitted work is saved as a
 * commit built from plumbing commands, so taking a snapshot never touches the
 * work tree or the index (see docs/DECISIONS.md).
 */
import * as args from "./args";
import { GitError } from "./errors";
import { output, resolve, run } from "./exec";
import { parseNul, parseStatus } from "./parse";
import type { FileChange, GitContext } from "./types";

export const BACKUP_PREFIX = "refs/kekenik/backup/";

/** `head` and `branch` are commits, `files` is a snapshot of uncommitted work. */
export type RecoveryKind = "head" | "branch" | "remote" | "tag" | "stash" | "files";

export interface RecoveryPoint {
  ref: string;
  oid: string;
  kind: RecoveryKind;
  /** The branch or tag name, or what was about to happen. */
  name: string;
  createdAt: Date;
}

let sequence = 0;

export async function createRecoveryPoint(
  repo: GitContext,
  kind: RecoveryKind,
  name: string,
  oid: string,
): Promise<RecoveryPoint> {
  const createdAt = new Date();
  // Unique even within one millisecond, and sortable by name.
  const id = `${createdAt.getTime()}-${(sequence = (sequence + 1) % 1000)}`;
  const ref = `${BACKUP_PREFIX}${id}/${kind}/${name}`;
  await output(repo, args.updateRefArgs(ref, oid));
  return { ref, oid, kind, name, createdAt };
}

/** Keeps the current commit reachable; `null` before the first commit. */
export async function backupHead(
  repo: GitContext,
  reason: string,
): Promise<RecoveryPoint | null> {
  const head = await resolve(repo, "HEAD");
  return head ? createRecoveryPoint(repo, "head", reason, head) : null;
}

interface Node {
  files: Map<string, { mode: string; oid: string }>;
  folders: Map<string, Node>;
}
const node = (): Node => ({ files: new Map(), folders: new Map() });

async function writeTree(repo: GitContext, tree: Node): Promise<string> {
  let input = "";
  for (const [name, child] of tree.folders) {
    input += `040000 tree ${await writeTree(repo, child)}\t${name}\0`;
  }
  for (const [name, { mode, oid }] of tree.files) {
    input += `${mode} blob ${oid}\t${name}\0`;
  }
  return (await output(repo, args.makeTreeArgs(), { stdin: input })).trim();
}

/** Stores the work tree content of `paths`; files that do not exist are skipped. */
async function hashFiles(repo: GitContext, paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  // `--stdin-paths` is one process for everything but cannot carry newlines.
  if (paths.every((p) => !p.includes("\n"))) {
    const out = await output(repo, args.hashStdinArgs(), {
      stdin: paths.map((p) => `${p}\n`).join(""),
    });
    return out.trim().split("\n");
  }
  const oids: string[] = [];
  for (const path of paths) {
    oids.push((await output(repo, args.hashFileArgs(path))).trim());
  }
  return oids;
}

/**
 * Saves uncommitted work, including untracked files. With `only`, limited to
 * those paths. Returns `null` when there is nothing that could be lost.
 */
export async function snapshotChanges(
  repo: GitContext,
  reason: string,
  only?: string[],
): Promise<RecoveryPoint | null> {
  const status = parseStatus(await output(repo, args.statusArgs()));
  const modes = new Map(
    parseNul(await output(repo, args.stagedFilesArgs())).map((entry) => [
      entry.slice(entry.indexOf("\t") + 1),
      entry.slice(0, 6),
    ]),
  );
  const wanted = only && new Set(only);
  const saved = status.changes.filter(
    (change: FileChange) =>
      (!wanted || wanted.has(change.path)) &&
      change.unstaged !== "deleted" &&
      !(change.staged === "deleted" && !change.unstaged) &&
      change.conflict !== "both-deleted" &&
      !change.submodule &&
      // Nested repositories end in a slash; links would be followed.
      !change.path.endsWith("/") &&
      modes.get(change.path) !== "120000",
  );
  if (!saved.length) return null;

  // A conflicted file missing from one side may not exist in the work tree.
  const paths: string[] = [];
  for (const change of saved) {
    if (change.kind !== "conflicted") paths.push(change.path);
    else if ((await run(repo, args.hashFileArgs(change.path))).code === 0) {
      paths.push(change.path);
    }
  }
  const oids = await hashFiles(repo, paths);
  const root = node();
  paths.forEach((path, index) => {
    const parts = path.split("/");
    const name = parts.pop()!;
    let folder = root;
    for (const part of parts) {
      if (!folder.folders.has(part)) folder.folders.set(part, node());
      folder = folder.folders.get(part)!;
    }
    const mode = modes.get(path) === "100755" ? "100755" : "100644";
    folder.files.set(name, { mode, oid: oids[index]! });
  });

  const commit = async (tree: string, parent: string | null) =>
    (
      await output(
        repo,
        args.commitTreeArgs(tree, `Kekenik safety copy: ${reason}`, parent ?? undefined),
      )
    ).trim();
  // Keep what was staged too; impossible while there are conflicts.
  const index = await run(repo, args.writeTreeArgs());
  const parent =
    index.code === 0
      ? await commit(index.stdout.trim(), status.head ?? null)
      : status.head;
  const oid = await commit(await writeTree(repo, root), parent ?? null);
  return createRecoveryPoint(repo, "files", reason, oid);
}

export async function listRecoveryPoints(repo: GitContext): Promise<RecoveryPoint[]> {
  const out = await output(repo, args.refArgs(BACKUP_PREFIX.slice(0, -1)));
  return out
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [ref, oid] = line.split("\0") as [string, string];
      const [id, kind, ...name] = ref.slice(BACKUP_PREFIX.length).split("/");
      return {
        ref,
        oid,
        kind: kind as RecoveryKind,
        name: name.join("/"),
        createdAt: new Date(Number(id!.split("-")[0])),
      };
    })
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export const deleteRecoveryPoint = async (repo: GitContext, point: RecoveryPoint) => {
  await output(repo, args.deleteRefArgs(point.ref));
};

/**
 * Brings back what a recovery point holds. Files overwrite the work tree;
 * commits come back as a new branch called `branchName`.
 */
export async function restoreRecoveryPoint(
  repo: GitContext,
  point: RecoveryPoint,
  branchName?: string,
): Promise<void> {
  if (point.kind === "files") {
    const paths = parseNul(await output(repo, args.listTreeArgs(point.oid)));
    await output(repo, args.restoreArgs({ source: point.oid, worktree: true }), {
      stdin: args.stdinPaths(paths),
    });
  } else if (point.kind === "stash") {
    await output(repo, args.stashStoreArgs(point.name, point.oid));
  } else if (point.kind === "tag") {
    const ref = `refs/tags/${point.name}`;
    if (await resolve(repo, ref)) throw new GitError("already-exists", ref);
    await output(repo, args.updateRefArgs(ref, point.oid));
  } else {
    if (!branchName) throw new GitError("invalid-name");
    await output(repo, args.branchCreateArgs(branchName, point.oid));
  }
}
