import * as args from "./args";
import { GitError } from "./errors";
import { output } from "./exec";
import { parseNameStatus, parseNumstat, type NumStat } from "./parse";
import { parsePatch, type FileDiff } from "./patch";
import type { CommitFile, Repo } from "./types";

export interface DiffResult {
  files: FileDiff[];
  /** Left out because they are too big to show. */
  tooLarge: { path: string; added: number; deleted: number }[];
}

export const MAX_DIFF_LINES = 20_000;
export const MAX_DIFF_CHARS = 4 * 1024 * 1024;

async function diff(
  repo: Repo,
  target: args.DiffTarget,
  maxLines = MAX_DIFF_LINES,
): Promise<DiffResult> {
  const stats = parseNumstat(await output(repo, args.numstatArgs(target)));
  const big = (s: NumStat) => s.added + s.deleted > maxLines;
  const tooLarge = stats.filter(big);
  const empty: DiffResult = { files: [], tooLarge };
  if (stats.length === tooLarge.length) return empty;
  let out: string;
  try {
    out = await output(repo, [
      ...args.diffArgs({ ...target, paths: [] }),
      "--",
      ...(target.paths?.length ? target.paths.map(args.literal) : ["."]),
      ...tooLarge.map((s) => `:(exclude,literal)${s.path}`),
    ]);
  } catch (error) {
    if ((error as GitError).code !== "output-too-large") throw error;
    return { files: [], tooLarge: stats };
  }
  // Few lines can still be huge, for example minified files.
  if (out.length > MAX_DIFF_CHARS) return { files: [], tooLarge: stats };
  return { files: parsePatch(out), tooLarge };
}

/** Quotes a name the way git does in patch headers. */
const quote = (name: string) =>
  /["\\\t\n\r]/.test(name)
    ? `"${name.replace(/["\\\t\n\r]/g, (c) =>
        c === "\t" ? "\\t" : c === "\n" ? "\\n" : c === "\r" ? "\\r" : `\\${c}`,
      )}"`
    : name;

/** Git has no diff for an untracked file without changing the index. */
async function untrackedDiff(repo: Repo, path: string): Promise<DiffResult> {
  const content = await repo.files.read(repo.path, path);
  const header = [
    `diff --git ${quote(`a/${path}`)} ${quote(`b/${path}`)}`,
    "new file mode 100644",
  ];
  const file: FileDiff = {
    path,
    status: "added",
    binary: content.binary,
    header,
    hunks: [],
  };
  if (content.binary) return { files: [file], tooLarge: [] };
  const rows = content.text?.split("\n") ?? [];
  const noNewline = rows.at(-1) !== "";
  if (!noNewline) rows.pop();
  if (content.text === null || rows.length > MAX_DIFF_LINES) {
    return { files: [], tooLarge: [{ path, added: rows.length, deleted: 0 }] };
  }
  if (rows.length) {
    const tab = path.includes(" ") ? "\t" : "";
    header.push("--- /dev/null", `+++ ${quote(`b/${path}`)}${tab}`);
    file.hunks.push({
      header: `@@ -0,0 +1,${rows.length} @@`,
      oldStart: 0,
      newStart: 1,
      lines: rows.map((text, index) => ({
        type: "add",
        text,
        newNumber: index + 1,
        noNewline: noNewline && index === rows.length - 1,
      })),
    });
  }
  return { files: [file], tooLarge: [] };
}

/** Changes not staged yet. Pass the old name too to see a rename. */
export async function diffUnstaged(
  repo: Repo,
  paths: string[] = [],
  { untracked = false } = {},
): Promise<DiffResult> {
  return untracked ? untrackedDiff(repo, paths[0]!) : diff(repo, { paths });
}

/** What the next commit would contain. */
export const diffStaged = (repo: Repo, paths: string[] = []) =>
  diff(repo, { staged: true, paths });

export async function emptyTree(repo: Repo): Promise<string> {
  return (await output(repo, args.emptyTreeArgs(), { stdin: "" })).trim();
}

/** A commit compared with its first parent. */
export async function diffCommit(
  repo: Repo,
  commit: { oid: string; parents: string[] },
  paths: string[] = [],
): Promise<DiffResult> {
  const from = commit.parents[0] ?? (await emptyTree(repo));
  return diff(repo, { from, to: commit.oid, paths });
}

export async function commitFiles(
  repo: Repo,
  commit: { oid: string; parents: string[] },
): Promise<CommitFile[]> {
  const from = commit.parents[0] ?? (await emptyTree(repo));
  return parseNameStatus(
    await output(repo, args.nameStatusArgs({ from, to: commit.oid })),
  );
}

/** What `to` changed in `paths` since it split from `from`. */
export const diffSinceSplit = (repo: Repo, from: string, to: string, paths: string[]) =>
  diff(repo, { from: `${from}...${to}`, paths });
