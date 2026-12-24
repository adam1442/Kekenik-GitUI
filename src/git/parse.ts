import type {
  BlameLine,
  ChangeKind,
  Commit,
  CommitFile,
  ConflictType,
  FileChange,
  Ref,
  ReflogEntry,
  Remote,
  Stash,
  Status,
} from "./types";

const KINDS: Record<string, ChangeKind> = {
  A: "added",
  C: "added",
  D: "deleted",
  M: "modified",
  T: "modified",
  R: "renamed",
};

const CONFLICTS: Record<string, ConflictType> = {
  UU: "both-modified",
  AA: "both-added",
  DD: "both-deleted",
  AU: "added-by-us",
  UA: "added-by-them",
  DU: "deleted-by-us",
  UD: "deleted-by-them",
};

/** Returns everything after the first `count` space-separated fields. */
function pathAfter(record: string, count: number): string {
  let index = 0;
  for (let field = 0; field < count; field++) index = record.indexOf(" ", index) + 1;
  return record.slice(index);
}

/** The work tree mode in field `index`, when it is not a plain file. */
function special(record: string, index: number): string | undefined {
  const mode = record.split(" ", index + 1)[index];
  return mode === "100755" || mode === "120000" ? mode : undefined;
}

/** An ordinary or renamed entry of porcelain v2. */
function tracked(record: string, path: string): FileChange {
  const [x, y] = [record[2]!, record[3]!];
  const sub = record.slice(5, 9);
  const staged = x === "." ? undefined : KINDS[x];
  const unstaged = y === "." ? undefined : KINDS[y];
  const change: FileChange = {
    path,
    kind:
      x === "D" || y === "D" ? "deleted" : x === "A" || y === "A" ? "added" : "modified",
  };
  if (staged) change.staged = staged;
  if (unstaged) change.unstaged = unstaged;
  const mode = special(record, 5);
  if (mode) change.mode = mode;
  if (sub.startsWith("S")) {
    change.submodule = {
      commitChanged: sub[1] === "C",
      modified: sub[2] === "M",
      untracked: sub[3] === "U",
    };
  }
  return change;
}

/** Parses `git status --porcelain=v2 --branch -z`. */
export function parseStatus(output: string): Status {
  const status: Status = {
    branch: null,
    upstream: null,
    ahead: 0,
    behind: 0,
    changes: [],
    head: null,
  };
  const records = output.split("\0");
  for (let i = 0; i < records.length; i++) {
    const record = records[i]!;
    const value = (prefix: string) => record.slice(prefix.length);
    if (record.startsWith("# branch.oid ")) {
      const oid = value("# branch.oid ");
      status.head = oid === "(initial)" ? null : oid;
    } else if (record.startsWith("# branch.head ")) {
      const head = value("# branch.head ");
      status.branch = head === "(detached)" ? null : head;
    } else if (record.startsWith("# branch.upstream ")) {
      status.upstream = value("# branch.upstream ");
    } else if (record.startsWith("# branch.ab ")) {
      const match = /\+(\d+) -(\d+)/.exec(record);
      status.ahead = Number(match?.[1] ?? 0);
      status.behind = Number(match?.[2] ?? 0);
    } else if (record.startsWith("1 ")) {
      status.changes.push(tracked(record, pathAfter(record, 8)));
    } else if (record.startsWith("2 ")) {
      // A rename or copy is followed by its original path as a separate record.
      const change = tracked(record, pathAfter(record, 9));
      status.changes.push({ ...change, kind: "renamed", originalPath: records[++i] });
    } else if (record.startsWith("u ")) {
      status.changes.push({
        path: pathAfter(record, 10),
        kind: "conflicted",
        conflict: CONFLICTS[record.slice(2, 4)],
        mode: special(record, 6),
      });
    } else if (record.startsWith("? ")) {
      status.changes.push({
        path: record.slice(2),
        kind: "untracked",
        unstaged: "untracked",
      });
    }
  }
  return status;
}

export function parseLines(output: string): string[] {
  return output
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export const parseNul = (output: string) => output.split("\0").filter(Boolean);

/** Parses `--name-status -z`. */
export function parseNameStatus(output: string): CommitFile[] {
  const fields = output.split("\0");
  const files: CommitFile[] = [];
  for (let i = 0; i < fields.length;) {
    // A newline separates the commit header from the first entry.
    const code = fields[i++]!.replace(/^\n+/, "");
    if (!code) continue;
    const kind = (KINDS[code[0]!] ?? "conflicted") as CommitFile["kind"];
    if (code[0] === "R" || code[0] === "C") {
      const originalPath = fields[i++]!;
      files.push({ path: fields[i++]!, originalPath, kind });
    } else {
      files.push({ path: fields[i++]!, kind });
    }
  }
  return files;
}

export interface NumStat {
  path: string;
  added: number;
  deleted: number;
  binary: boolean;
}

/** Parses `--numstat -z`. */
export function parseNumstat(output: string): NumStat[] {
  const fields = output.split("\0");
  const stats: NumStat[] = [];
  for (let i = 0; i < fields.length; i++) {
    const match = /^(\d+|-)\t(\d+|-)\t([\s\S]*)$/.exec(fields[i]!);
    if (!match) continue;
    let path = match[3]!;
    // A rename has an empty path followed by the old and new names.
    if (!path) path = fields[(i += 2)]!;
    const binary = match[1] === "-";
    stats.push({
      path,
      binary,
      added: binary ? 0 : Number(match[1]),
      deleted: binary ? 0 : Number(match[2]),
    });
  }
  return stats;
}

/** Parses the records made by `logArgs`; with `--follow` also the file names. */
export function parseLog(output: string): (Commit & { files: CommitFile[] })[] {
  return output
    .split("\x1e")
    .slice(1)
    .map((record) => {
      const fields = record.split("\0");
      const [oid, parents, an, ae, ad, cn, cd, refs, subject, body] = fields;
      return {
        oid: oid!,
        parents: parents!.split(" ").filter(Boolean),
        authorName: an!,
        authorEmail: ae!,
        authorDate: ad!,
        committerName: cn!,
        committerDate: cd!,
        refs: refs!
          .split(", ")
          .filter(Boolean)
          .flatMap((ref) => ref.replace(/^tag: /, "").split(" -> ")),
        subject: subject!,
        body: body!.replace(/\n+$/, ""),
        files: parseNameStatus(fields.slice(10).join("\0").replace(/^\n+/, "")),
      };
    });
}

/** Parses the output of `refArgs`. */
export function parseRefs(output: string): Ref[] {
  return output
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      const [full, oid, peeled, upstream, track, head, date, subject, symref] =
        line.split("\0");
      // `origin/HEAD` only points at another branch.
      if (symref) return [];
      const match = /^refs\/(heads|remotes|tags)\/(.+)$/.exec(full!);
      if (!match) return [];
      return [
        {
          fullName: full!,
          name: match[2]!,
          type: match[1] === "heads" ? "branch" : match[1] === "tags" ? "tag" : "remote",
          oid: peeled || oid!,
          upstream: upstream || null,
          ahead: Number(/ahead (\d+)/.exec(track!)?.[1] ?? 0),
          behind: Number(/behind (\d+)/.exec(track!)?.[1] ?? 0),
          gone: track === "gone",
          current: head === "*",
          date: date!,
          subject: subject!,
          annotated: Boolean(peeled),
        } satisfies Ref,
      ];
    });
}

const records = (output: string) =>
  output
    .split("\x1e")
    .map((record) => record.replace(/^\n/, ""))
    .filter(Boolean)
    .map((record) => record.split("\0"));

export const parseStashes = (output: string): Stash[] =>
  records(output).map(([oid, selector, message, date]) => ({
    oid: oid!,
    selector: selector!,
    message: message!,
    date: date!,
  }));

export const parseReflog = (output: string): ReflogEntry[] =>
  records(output).map(([oid, selector, message, date]) => ({
    oid: oid!,
    selector: selector!,
    message: message!,
    date: date!,
  }));

/** Parses `config --null --get-regexp` for remote URLs. */
export function parseRemotes(output: string): Remote[] {
  const remotes = new Map<string, Remote>();
  for (const entry of parseNul(output)) {
    const split = entry.indexOf("\n");
    const match = /^remote\.(.+)\.(url|pushurl)$/.exec(entry.slice(0, split));
    if (!match) continue;
    const name = match[1]!;
    const remote = remotes.get(name) ?? { name, url: "", pushUrl: null };
    remote[match[2] === "url" ? "url" : "pushUrl"] = entry.slice(split + 1);
    remotes.set(name, remote);
  }
  return [...remotes.values()];
}

/** Parses `git blame --porcelain`. */
export function parseBlame(output: string): BlameLine[] {
  const commits = new Map<
    string,
    { author: string; authorTime: number; summary: string }
  >();
  const lines: BlameLine[] = [];
  let oid = "";
  let line = 0;
  for (const row of output.split("\n")) {
    const header = /^([0-9a-f]{40,64}) \d+ (\d+)/.exec(row);
    if (header) {
      oid = header[1]!;
      line = Number(header[2]);
      if (!commits.has(oid)) commits.set(oid, { author: "", authorTime: 0, summary: "" });
    } else if (row.startsWith("\t")) {
      lines.push({ oid, line, text: row.slice(1), ...commits.get(oid)! });
    } else if (row.startsWith("author ")) {
      commits.get(oid)!.author = row.slice(7);
    } else if (row.startsWith("author-time ")) {
      commits.get(oid)!.authorTime = Number(row.slice(12));
    } else if (row.startsWith("summary ")) {
      commits.get(oid)!.summary = row.slice(8);
    }
  }
  return lines;
}

export interface Progress {
  phase: string;
  percent: number;
}

/** Reads a progress line of clone, fetch or push. */
export function parseProgress(line: string): Progress | null {
  const match = /^(?:remote: )?([A-Za-z][A-Za-z ]+?):\s+(\d{1,3})%/.exec(line);
  return match ? { phase: match[1]!, percent: Number(match[2]) } : null;
}
