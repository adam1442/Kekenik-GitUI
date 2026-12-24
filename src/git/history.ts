import * as args from "./args";
import { output, resolve } from "./exec";
import { parseBlame, parseLog, parseReflog } from "./parse";
import type { BlameLine, Commit, CommitFile, GitContext, ReflogEntry } from "./types";

export interface LogPage {
  commits: Commit[];
  hasMore: boolean;
}

export async function log(
  repo: GitContext,
  { limit = 200, ...options }: args.LogOptions = {},
): Promise<LogPage> {
  // Before the first commit there is no HEAD to walk.
  if (!options.all && !options.revisions && !(await resolve(repo, "HEAD"))) {
    return { commits: [], hasMore: false };
  }
  const out = await output(repo, args.logArgs({ ...options, limit: limit + 1 }));
  const commits = parseLog(out).map((entry): Commit => entry);
  return { commits: commits.slice(0, limit), hasMore: commits.length > limit };
}

export async function getCommit(repo: GitContext, revision: string): Promise<Commit> {
  const page = await log(repo, { limit: 1, revisions: [revision] });
  return page.commits[0]!;
}

/** Commits that touched a file, newest first, following renames. */
export async function fileHistory(
  repo: GitContext,
  path: string,
  { limit = 100, skip = 0 } = {},
): Promise<(Commit & { files: CommitFile[] })[]> {
  if (!(await resolve(repo, "HEAD"))) return [];
  return parseLog(await output(repo, args.logArgs({ follow: path, limit, skip })));
}

export const blame = async (
  repo: GitContext,
  path: string,
  revision?: string,
): Promise<BlameLine[]> => parseBlame(await output(repo, args.blameArgs(path, revision)));

/** Where HEAD has been: the way back after a mistake. */
export async function reflog(repo: GitContext, limit = 200): Promise<ReflogEntry[]> {
  if (!(await resolve(repo, "HEAD"))) return [];
  return parseReflog(await output(repo, args.reflogArgs(limit)));
}
