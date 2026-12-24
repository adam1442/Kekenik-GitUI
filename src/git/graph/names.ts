/** Names of branches and tags as shown in the graph. */

export interface Decoration {
  kind: "head" | "branch" | "remote" | "tag";
  name: string;
  fullName: string;
  /** The checked-out branch. */
  current: boolean;
}

/**
 * The pills of a commit. `%D` lists `HEAD` right before the branch it is on;
 * `refs/remotes/<remote>/HEAD` only repeats another ref.
 */
export function decorations(refs: readonly string[]): Decoration[] {
  const result: Decoration[] = [];
  let head = false;
  refs.forEach((ref) => {
    if (ref === "HEAD") {
      head = true;
      return;
    }
    const match = /^refs\/(heads|remotes|tags)\/(.+)$/.exec(ref);
    if (!match || /^refs\/remotes\/[^/]+\/HEAD$/.test(ref)) return;
    const kind = match[1] === "heads" ? "branch" : match[1] === "tags" ? "tag" : "remote";
    const current = head && kind === "branch" && refs[refs.indexOf("HEAD") + 1] === ref;
    result.push({ kind, name: match[2]!, fullName: ref, current });
  });
  // HEAD on no branch gets a pill of its own.
  if (head && !result.some((d) => d.current)) {
    result.unshift({ kind: "head", name: "HEAD", fullName: "HEAD", current: true });
  }
  const order = { head: 0, branch: 1, tag: 2, remote: 3 };
  return result.sort(
    (a, b) => Number(b.current) - Number(a.current) || order[a.kind] - order[b.kind],
  );
}

/** The branch a commit is the tip of; a local name wins over a remote one. */
export function branchName(refs: readonly string[]): string | null {
  const all = decorations(refs);
  const local = all.find((d) => d.kind === "branch");
  if (local) return local.name;
  const remote = all.find((d) => d.kind === "remote");
  return remote ? remote.name.slice(remote.name.indexOf("/") + 1) : null;
}

/** The branch named in the message Git and GitHub write for a merge. */
export function mergedBranchName(subject: string): string | null {
  const match =
    /^Merge (?:remote-tracking )?branch '([^']+)'/.exec(subject) ??
    /^Merge pull request #\d+ from [^/\s]+\/(\S+)/.exec(subject);
  return match ? match[1]! : null;
}

/** The main branch, by the usual names, local or on a server. */
export function isMainRef(fullName: string): boolean {
  return /^refs\/(heads|remotes\/[^/]+)\/(main|master|trunk)$/.test(fullName);
}
