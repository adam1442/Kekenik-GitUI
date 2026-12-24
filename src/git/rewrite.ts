/** Actions that move or rewrite history. Each saves a recovery point first. */
import * as args from "./args";
import { output } from "./exec";
import { integrate, type Outcome } from "./merge";
import { backupHead, snapshotChanges, type RecoveryPoint } from "./recovery";
import type { Repo } from "./types";

export const rebase = async (repo: Repo, upstream: string): Promise<Outcome> =>
  integrate(repo, args.rebaseArgs(upstream), await backupHead(repo, "rebase"));

/** `mainline` (usually 1) is required for merge commits. */
export const cherryPick = async (
  repo: Repo,
  oids: string[],
  mainline?: number,
): Promise<Outcome> =>
  integrate(
    repo,
    args.cherryPickArgs(oids, mainline),
    await backupHead(repo, "cherry-pick"),
  );

export const revert = async (
  repo: Repo,
  oids: string[],
  mainline?: number,
): Promise<Outcome> =>
  integrate(repo, args.revertArgs(oids, mainline), await backupHead(repo, "revert"));

export async function reset(
  repo: Repo,
  revision: string,
  mode: "soft" | "mixed" | "hard",
): Promise<{ head: RecoveryPoint | null; files: RecoveryPoint | null }> {
  const head = await backupHead(repo, `reset-${mode}`);
  // Only a hard reset overwrites files.
  const files = mode === "hard" ? await snapshotChanges(repo, "reset-hard") : null;
  await output(repo, args.resetArgs(mode, revision));
  return { head, files };
}
