/** Talking to servers: fetch, pull, push. */
import type { RunOptions } from "@/platform/types";
import * as args from "./args";
import { status } from "./changes";
import { GitError } from "./errors";
import { output, resolve } from "./exec";
import { merge, type Outcome } from "./merge";
import { parseLines } from "./parse";
import { createRecoveryPoint, type RecoveryPoint } from "./recovery";
import { rebase } from "./rewrite";
import type { Repo } from "./types";

export const fetch = async (repo: Repo, remote: string, options?: RunOptions) => {
  await output(repo, args.fetchArgs(remote), options);
};

/** How many commits each side has that the other does not. */
export async function aheadBehind(repo: Repo, local: string, other: string) {
  const out = await output(repo, args.leftRightCountArgs(local, other));
  const [ahead, behind] = out.trim().split(/\s+/).map(Number);
  return { ahead: ahead!, behind: behind! };
}

async function tracking(repo: Repo) {
  const current = await status(repo);
  if (!current.branch) throw new GitError("detached");
  const remotes = parseLines(await output(repo, args.remoteListArgs()));
  // Remote names may contain slashes; take the longest that fits.
  const remote = remotes
    .filter((name) => current.upstream?.startsWith(`${name}/`))
    .sort((a, b) => b.length - a.length)[0];
  return {
    branch: current.branch,
    remotes,
    upstream: remote
      ? { remote, branch: current.upstream!.slice(remote.length + 1) }
      : null,
  };
}

/** `ff-only` never creates a merge commit; it fails when both sides moved. */
export type PullMode = "ff-only" | "merge" | "rebase";

export async function pull(
  repo: Repo,
  mode: PullMode = "ff-only",
  options?: RunOptions,
): Promise<Outcome> {
  const { upstream } = await tracking(repo);
  if (!upstream) throw new GitError("no-upstream", "", ["publish-branch"]);
  await fetch(repo, upstream.remote, options);
  const ref = `refs/remotes/${upstream.remote}/${upstream.branch}`;
  if (!(await resolve(repo, ref))) throw new GitError("upstream-gone", ref);
  if (mode === "rebase") return rebase(repo, ref);
  return merge(repo, ref, mode === "ff-only" ? "ff-only" : "default");
}

export interface PushOptions extends RunOptions {
  /** Used to publish a branch that has no upstream yet. */
  remote?: string;
  /** Replaces the server's commits, only if they are the ones last fetched. */
  forceWithLease?: boolean;
}

export async function push(
  repo: Repo,
  { remote, forceWithLease, ...options }: PushOptions = {},
): Promise<{ published: boolean; recovery: RecoveryPoint | null }> {
  const { branch, upstream, remotes } = await tracking(repo);
  const target =
    upstream?.remote ?? remote ?? (remotes.includes("origin") ? "origin" : remotes[0]);
  if (!target) throw new GitError("no-remote");
  const name = upstream?.branch ?? branch;
  let lease: { ref: string; oid: string } | undefined;
  let recovery: RecoveryPoint | null = null;
  if (forceWithLease) {
    const oid = await resolve(repo, `refs/remotes/${target}/${name}`);
    if (!oid) throw new GitError("upstream-gone");
    lease = { ref: `refs/heads/${name}`, oid };
    recovery = await createRecoveryPoint(repo, "remote", name, oid);
  }
  await output(
    repo,
    args.pushArgs(target, [`refs/heads/${branch}:refs/heads/${name}`], {
      setUpstream: !upstream,
      lease,
    }),
    options,
  );
  return { published: !upstream, recovery };
}

export const pushTag = async (
  repo: Repo,
  remote: string,
  tag: string,
  options?: RunOptions,
) => {
  const ref = `refs/tags/${tag}`;
  await output(repo, args.pushArgs(remote, [`${ref}:${ref}`]), options);
};

export async function deleteRemoteBranch(
  repo: Repo,
  remote: string,
  branch: string,
  options?: RunOptions,
): Promise<RecoveryPoint | null> {
  const oid = await resolve(repo, `refs/remotes/${remote}/${branch}`);
  const recovery = oid ? await createRecoveryPoint(repo, "remote", branch, oid) : null;
  await output(
    repo,
    args.pushArgs(remote, [`refs/heads/${branch}`], { delete: true }),
    options,
  );
  return recovery;
}

export const deleteRemoteTag = async (
  repo: Repo,
  remote: string,
  tag: string,
  options?: RunOptions,
) => {
  await output(
    repo,
    args.pushArgs(remote, [`refs/tags/${tag}`], { delete: true }),
    options,
  );
};
