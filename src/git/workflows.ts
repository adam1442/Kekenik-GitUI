import type { GitRunner, RunOptions } from "@/platform/types";
import { displayPath } from "./bytes";
import { fetchArgs, localBranchArgs, remoteListArgs, statusArgs } from "./args";
import { output } from "./exec";
import { parseLines, parseStatus } from "./parse";
import type { RepositorySnapshot } from "./types";

export const repositoryName = (path: string) =>
  displayPath(path.split(/[\\/]/).filter(Boolean).pop() ?? path);

export async function loadSnapshot(
  git: GitRunner,
  path: string,
): Promise<RepositorySnapshot> {
  const [status, branches, remotes] = await Promise.all([
    output({ git, path }, statusArgs()),
    output({ git, path }, localBranchArgs()),
    output({ git, path }, remoteListArgs()),
  ]);
  return {
    ...parseStatus(status),
    path,
    name: repositoryName(path),
    branches: parseLines(branches),
    remotes: parseLines(remotes),
  };
}

/** The remote of the current branch, else `origin`, else the first one. */
export function defaultRemote(snapshot: RepositorySnapshot): string | null {
  const { upstream, remotes } = snapshot;
  return (
    remotes.find((remote) => upstream?.startsWith(`${remote}/`)) ??
    remotes.find((remote) => remote === "origin") ??
    remotes[0] ??
    null
  );
}

export async function fetchRemote(
  git: GitRunner,
  path: string,
  remote: string,
  options?: RunOptions,
) {
  await output({ git, path }, fetchArgs(remote), options);
}
