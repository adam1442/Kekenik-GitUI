import * as args from "./args";
import { GitError } from "./errors";
import { output, resolve } from "./exec";
import { parseRefs } from "./parse";
import { createRecoveryPoint, type RecoveryPoint } from "./recovery";
import type { GitContext, Ref } from "./types";

export const listRefs = async (repo: GitContext): Promise<Ref[]> =>
  parseRefs(await output(repo, args.refArgs("refs/heads", "refs/remotes", "refs/tags")));

/** The rules of `git check-ref-format`, for instant feedback while typing. */
export function isValidRefName(name: string): boolean {
  return (
    name !== "" &&
    name !== "@" &&
    name !== "HEAD" &&
    !name.startsWith("-") &&
    !name.endsWith(".") &&
    // eslint-disable-next-line no-control-regex
    !/[\x00-\x20~^:?*[\\\x7f]|\.\.|@\{|\/\/|^\/|\/$|(^|\/)\.|\.lock(\/|$)/.test(name)
  );
}

function checkName(name: string) {
  if (!isValidRefName(name)) throw new GitError("invalid-name", name);
}

export async function createBranch(
  repo: GitContext,
  name: string,
  { start, switchTo = true }: { start?: string; switchTo?: boolean } = {},
) {
  checkName(name);
  await output(
    repo,
    switchTo ? args.switchCreateArgs(name, start) : args.branchCreateArgs(name, start),
  );
}

export const switchBranch = async (repo: GitContext, name: string) => {
  await output(repo, args.switchArgs(name));
};

/** Looks at an old commit without being on a branch. */
export const switchToCommit = async (repo: GitContext, revision: string) => {
  await output(repo, args.switchDetachArgs(revision));
};

/** Makes a local branch that follows `origin/name` and switches to it. */
export async function checkoutRemoteBranch(
  repo: GitContext,
  remoteBranch: string,
  localName: string,
) {
  checkName(localName);
  await output(repo, args.switchCreateArgs(localName, remoteBranch, true));
}

export async function renameBranch(repo: GitContext, from: string, to: string) {
  checkName(to);
  await output(repo, args.branchRenameArgs(from, to));
}

/** Without `force`, git refuses when commits would only live on this branch. */
export async function deleteBranch(
  repo: GitContext,
  name: string,
  { force = false } = {},
): Promise<RecoveryPoint> {
  const oid = await resolve(repo, `refs/heads/${name}`);
  if (!oid) throw new GitError("not-found", name);
  const point = await createRecoveryPoint(repo, "branch", name, oid);
  await output(repo, args.branchDeleteArgs(name, force));
  return point;
}

export const setUpstream = async (
  repo: GitContext,
  branch: string,
  upstream: string | null,
) => {
  await output(repo, args.setUpstreamArgs(branch, upstream));
};
