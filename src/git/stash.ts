import * as args from "./args";
import { listConflicts } from "./merge";
import { classify, GitError } from "./errors";
import { output, resolve, run } from "./exec";
import { parseStashes } from "./parse";
import { parsePatch, type FileDiff } from "./patch";
import { createRecoveryPoint, type RecoveryPoint } from "./recovery";
import type { Repo, Stash } from "./types";

export const listStashes = async (repo: Repo): Promise<Stash[]> =>
  parseStashes(await output(repo, args.stashListArgs()));

/** "Save for later". Resolves `false` when there was nothing to save. */
export async function saveStash(
  repo: Repo,
  {
    message = "",
    includeUntracked = true,
    keepIndex = false,
    paths,
  }: {
    message?: string;
    includeUntracked?: boolean;
    keepIndex?: boolean;
    paths?: string[];
  } = {},
): Promise<boolean> {
  if (!(await resolve(repo, "HEAD"))) throw new GitError("no-commits");
  const before = await resolve(repo, "refs/stash");
  await output(
    repo,
    args.stashPushArgs({
      message: message || "Saved for later",
      includeUntracked,
      keepIndex,
      paths,
    }),
  );
  return before !== (await resolve(repo, "refs/stash"));
}

/** Brings stashed changes back and keeps the entry. */
export async function applyStash(
  repo: Repo,
  selector: string,
  { restoreIndex = false } = {},
): Promise<"done" | "conflicts"> {
  const result = await run(repo, args.stashApplyArgs(selector, restoreIndex));
  if (result.code === 0) return "done";
  if ((await listConflicts(repo)).length) return "conflicts";
  throw classify(result);
}

export async function dropStash(repo: Repo, selector: string): Promise<RecoveryPoint> {
  const entry = (await listStashes(repo)).find((s) => s.selector === selector);
  if (!entry) throw new GitError("not-found", selector);
  const point = await createRecoveryPoint(repo, "stash", "dropped", entry.oid);
  await output(repo, args.stashDropArgs(selector));
  return point;
}

/** Applies and removes. The entry stays when there are conflicts. */
export async function popStash(repo: Repo, selector: string) {
  const result = await applyStash(repo, selector);
  const recovery = result === "done" ? await dropStash(repo, selector) : null;
  return { result, recovery };
}

/**
 * Not `git stash show`: some Git builds drop the requested `a/` and `b/`
 * prefixes there, which cuts the first letters off every file name.
 */
export async function stashDiff(repo: Repo, selector: string): Promise<FileDiff[]> {
  const tracked = await output(
    repo,
    args.diffArgs({ from: `${selector}^1`, to: selector }),
  );
  // Untracked files are kept in a third parent, which only exists if there are any.
  const third = await resolve(repo, `${selector}^3`);
  let untracked = "";
  if (third) {
    const empty = await output(repo, args.makeTreeArgs(), { stdin: "" });
    untracked = await output(repo, args.diffArgs({ from: empty.trim(), to: third }));
  }
  return [...parsePatch(tracked), ...parsePatch(untracked)];
}
