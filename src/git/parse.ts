import type { ChangeKind, FileChange, Status } from "./types";

function kindFromCodes(xy: string): ChangeKind {
  if (xy.includes("D")) return "deleted";
  if (xy.includes("A")) return "added";
  return "modified";
}

/** Returns everything after the first `count` space-separated fields. */
function pathAfter(record: string, count: number): string {
  let index = 0;
  for (let field = 0; field < count; field++) index = record.indexOf(" ", index) + 1;
  return record.slice(index);
}

/** Parses `git status --porcelain=v2 --branch -z`. */
export function parseStatus(output: string): Status {
  const status: Status = {
    branch: null,
    upstream: null,
    ahead: 0,
    behind: 0,
    changes: [],
  };
  const records = output.split("\0");
  for (let i = 0; i < records.length; i++) {
    const record = records[i]!;
    const xy = record.slice(2, 4);
    let change: FileChange | undefined;
    if (record.startsWith("# branch.head ")) {
      const head = record.slice("# branch.head ".length);
      status.branch = head === "(detached)" ? null : head;
    } else if (record.startsWith("# branch.upstream ")) {
      status.upstream = record.slice("# branch.upstream ".length);
    } else if (record.startsWith("# branch.ab ")) {
      const match = /\+(\d+) -(\d+)/.exec(record);
      status.ahead = Number(match?.[1] ?? 0);
      status.behind = Number(match?.[2] ?? 0);
    } else if (record.startsWith("1 ")) {
      change = { path: pathAfter(record, 8), kind: kindFromCodes(xy) };
    } else if (record.startsWith("2 ")) {
      // A rename or copy is followed by its original path as a separate record.
      const originalPath = records[++i];
      change = { path: pathAfter(record, 9), kind: "renamed", originalPath };
    } else if (record.startsWith("u ")) {
      change = { path: pathAfter(record, 10), kind: "conflicted" };
    } else if (record.startsWith("? ")) {
      change = { path: record.slice(2), kind: "untracked" };
    }
    if (change) status.changes.push(change);
  }
  return status;
}

export function parseLines(output: string): string[] {
  return output
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}
