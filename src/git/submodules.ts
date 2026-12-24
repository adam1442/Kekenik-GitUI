import * as args from "./args";
import { status } from "./changes";
import { output } from "./exec";
import { parseNul } from "./parse";
import type { Repo, Submodule } from "./types";

/**
 * Read from the index and `status`, so git never runs inside a submodule whose
 * configuration Kekenik has not inspected.
 */
export async function listSubmodules(repo: Repo): Promise<Submodule[]> {
  const changes = new Map((await status(repo)).changes.map((c) => [c.path, c.submodule]));
  return parseNul(await output(repo, args.stagedFilesArgs()))
    .filter((entry) => entry.startsWith("160000 "))
    .map((entry) => {
      const path = entry.slice(entry.indexOf("\t") + 1);
      return {
        path,
        oid: entry.split(" ")[1]!,
        commitChanged: false,
        modified: false,
        untracked: false,
        ...changes.get(path),
      };
    });
}
