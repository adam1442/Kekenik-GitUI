/** What the Branches screen needs to know before the user acts. */
import * as args from "./args";
import { listRefs } from "./branches";
import { output, resolve, run } from "./exec";
import { log } from "./history";
import { parseNameStatus } from "./parse";
import { aheadBehind } from "./sync";
import type { Ref, Repo } from "./types";

export interface Overview {
  refs: Ref[];
  /** Full names of branches whose commits are all in the current one. */
  merged: Set<string>;
}

export async function branchOverview(repo: Repo): Promise<Overview> {
  const refs = await listRefs(repo);
  const merged = (await resolve(repo, "HEAD"))
    ? await output(repo, args.mergedRefArgs("HEAD", "refs/heads", "refs/remotes"))
    : "";
  return { refs, merged: new Set(merged.split("\n").filter(Boolean)) };
}

/** A name people and merge messages can use; full only when it would be ambiguous. */
export function mergeName(ref: Ref, refs: Ref[]): string {
  const clash = refs.some((r) => r.name === ref.name && r.fullName !== ref.fullName);
  return clash ? ref.fullName : ref.name;
}

/** Branches that are usually shared and should not be removed or rewritten. */
export const isProtectedName = (name: string) =>
  /^(main|master|develop|dev|trunk)$|^release\//.test(name);

export interface MergePreview {
  /** Commits that would arrive. */
  incoming: number;
  /** Commits only the current branch has. */
  own: number;
  /** The newest incoming commit titles. */
  subjects: string[];
  files: number;
  /** `null` when this version of Git cannot tell in advance. */
  conflicts: string[] | null;
}

/** Looks at what merging `ref` into `into` would do, without doing it. */
export async function mergePreview(
  repo: Repo,
  ref: string,
  into = "HEAD",
): Promise<MergePreview> {
  const { ahead: own, behind: incoming } = await aheadBehind(repo, into, ref);
  if (!incoming) {
    return { incoming, own, subjects: [], files: 0, conflicts: [] };
  }
  const { commits } = await log(repo, { limit: 5, revisions: [`${into}..${ref}`] });
  // Without a common ancestor there is no three-dot range.
  const changed = await run(repo, args.nameStatusArgs({ from: `${into}...${ref}` }));
  let conflicts: string[] | null = [];
  if (own) {
    const trial = await run(repo, args.mergeTreeArgs(into, ref));
    if (trial.code === 1) {
      conflicts = [...new Set(trial.stdout.split("\0").slice(1).filter(Boolean))];
    } else if (trial.code !== 0) conflicts = null;
  }
  return {
    incoming,
    own,
    subjects: commits.map((c) => c.subject),
    files: changed.code === 0 ? parseNameStatus(changed.stdout).length : 0,
    conflicts,
  };
}
