/** Unified diffs: parsing, and building patches for a selection of lines. */

export interface DiffLine {
  type: "context" | "add" | "del";
  /** Without the leading marker; a CR of a Windows line ending is kept. */
  text: string;
  noNewline: boolean;
  oldNumber?: number;
  newNumber?: number;
}

export interface Hunk {
  header: string;
  oldStart: number;
  newStart: number;
  lines: DiffLine[];
}

export interface FileDiff {
  path: string;
  originalPath?: string;
  status: "modified" | "added" | "deleted" | "renamed";
  binary: boolean;
  /** Everything before the first hunk, as git wrote it. */
  header: string[];
  hunks: Hunk[];
}

/** Undoes git's C-style quoting of unusual file names. */
export function unquote(value: string): string {
  if (!value.startsWith('"')) return value;
  const named: Record<string, string> = {
    a: "\x07",
    b: "\b",
    f: "\f",
    n: "\n",
    r: "\r",
    t: "\t",
    v: "\v",
  };
  return value
    .slice(1, -1)
    .replace(/\\([0-7]{3}|.)/g, (_, code: string) =>
      code.length === 3 ? String.fromCharCode(parseInt(code, 8)) : (named[code] ?? code),
    );
}

/** A name from a `---`/`+++` line, without its `a/` or `b/` prefix. */
const sideName = (value: string) => unquote(value.replace(/\t$/, "")).slice(2);

function fileFromHeader(header: string[]): FileDiff {
  const find = (prefix: string) =>
    header.find((line) => line.startsWith(prefix))?.slice(prefix.length);
  const renameFrom = find("rename from ");
  const renameTo = find("rename to ");
  const minus = find("--- ");
  const plus = find("+++ ");
  let path: string;
  if (renameTo !== undefined) path = unquote(renameTo);
  else if (plus !== undefined && plus !== "/dev/null") path = sideName(plus);
  else if (minus !== undefined && minus !== "/dev/null") path = sideName(minus);
  else {
    // Binary or mode-only: both names are equal, so the line splits in half.
    const names = header[0]!.slice("diff --git ".length);
    path = sideName(names.slice((names.length + 1) / 2));
  }
  return {
    path,
    originalPath: renameFrom === undefined ? undefined : unquote(renameFrom),
    status:
      renameTo !== undefined
        ? "renamed"
        : find("new file mode ") !== undefined
          ? "added"
          : find("deleted file mode ") !== undefined
            ? "deleted"
            : "modified",
    binary: header.some((l) => l.startsWith("Binary files ") || l === "GIT binary patch"),
    header,
    hunks: [],
  };
}

export function parsePatch(text: string): FileDiff[] {
  const rows = text.split("\n");
  if (rows.at(-1) === "") rows.pop();
  const files: FileDiff[] = [];
  let header: string[] | null = null;
  let hunk: Hunk | null = null;
  let oldLeft = 0;
  let newLeft = 0;
  let oldNumber = 0;
  let newNumber = 0;
  const flush = () => {
    if (header) files.push(fileFromHeader(header));
    header = null;
  };
  for (const row of rows) {
    if (row.startsWith("\\") && hunk) {
      const last = hunk.lines.at(-1);
      if (last) last.noNewline = true;
    } else if (hunk && (oldLeft > 0 || newLeft > 0)) {
      const type = row[0] === "+" ? "add" : row[0] === "-" ? "del" : "context";
      const line: DiffLine = { type, text: row.slice(1), noNewline: false };
      if (type !== "add") {
        line.oldNumber = oldNumber++;
        oldLeft--;
      }
      if (type !== "del") {
        line.newNumber = newNumber++;
        newLeft--;
      }
      hunk.lines.push(line);
    } else if (row.startsWith("diff --git ")) {
      flush();
      hunk = null;
      header = [row];
    } else if (row.startsWith("@@ ")) {
      flush();
      const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(row);
      if (!match || files.length === 0) continue;
      oldNumber = Number(match[1]);
      newNumber = Number(match[3]);
      oldLeft = Number(match[2] ?? 1);
      newLeft = Number(match[4] ?? 1);
      hunk = { header: row, oldStart: oldNumber, newStart: newNumber, lines: [] };
      files.at(-1)!.hunks.push(hunk);
    } else if (header) {
      header.push(row);
    }
  }
  flush();
  return files;
}

/** A hunk, or only some of its lines (indexes into `Hunk.lines`). */
export interface Selection {
  hunk: number;
  lines?: number[];
}

/**
 * Reduces one hunk to the selected changes. A patch applied forwards must match
 * the old side, so unselected removals stay as context and unselected additions
 * vanish; applied in reverse it must match the new side, so the other way round.
 */
function reduce(hunk: Hunk, chosen: Set<number> | null, reverse: boolean): DiffLine[] {
  const kept = hunk.lines.flatMap((line, index): DiffLine[] => {
    if (line.type === "context" || !chosen || chosen.has(index)) return [line];
    const present = line.type === (reverse ? "add" : "del");
    return present ? [{ ...line, type: "context" }] : [];
  });
  // A context line without a newline that gains a follower on one side only
  // has to be rewritten, or the two lines would be joined.
  return kept.flatMap((line, index): DiffLine[] => {
    if (line.type !== "context" || !line.noNewline) return [line];
    const rest = kept.slice(index + 1);
    const followed = (type: DiffLine["type"]) => rest.some((l) => l.type === type);
    if (!followed("add") && !followed("del")) return [line];
    return [
      { ...line, type: "del", noNewline: !followed("del") },
      { ...line, type: "add", noNewline: !followed("add") },
    ];
  });
}

/** Builds a patch for `git apply`, or `null` when nothing is selected. */
export function buildPatch(
  file: FileDiff,
  selection: Selection[],
  { reverse = false } = {},
): string | null {
  const hunks: string[] = [];
  let hasOld = false;
  let hasNew = false;
  for (const [index, hunk] of file.hunks.entries()) {
    const wanted = selection.filter((s) => s.hunk === index);
    if (!wanted.length) continue;
    const chosen = wanted.some((s) => !s.lines)
      ? null
      : new Set(wanted.flatMap((s) => s.lines!));
    const lines = reduce(hunk, chosen, reverse);
    if (lines.every((l) => l.type === "context")) continue;
    const oldCount = lines.filter((l) => l.type !== "add").length;
    const newCount = lines.filter((l) => l.type !== "del").length;
    hasOld ||= oldCount > 0;
    hasNew ||= newCount > 0;
    const start = (value: number, count: number) => (count ? value || 1 : value);
    hunks.push(
      `@@ -${start(hunk.oldStart, oldCount)},${oldCount} +${start(hunk.newStart, newCount)},${newCount} @@`,
      ...lines.flatMap((line) => {
        const marker = line.type === "add" ? "+" : line.type === "del" ? "-" : " ";
        const row = `${marker}${line.text}`;
        return line.noNewline ? [row, "\\ No newline at end of file"] : [row];
      }),
    );
  }
  if (!hunks.length) return null;

  let header = file.header;
  const partialAdd = file.status === "added" && hasOld;
  const partialDelete = file.status === "deleted" && hasNew;
  // Part of a new, deleted or renamed file is an ordinary modification.
  if (partialAdd || partialDelete || file.status === "renamed") {
    const source = partialDelete ? "--- " : "+++ ";
    const name = header
      .find((l) => l.startsWith(source))
      ?.slice(4)
      .replace(/\t$/, "");
    if (name) {
      const bare = name.replace(/^("?)[ab]\//, "$1");
      const side = (prefix: string) => bare.replace(/^("?)/, `$1${prefix}/`);
      const tab = bare.includes(" ") ? "\t" : "";
      header = [
        `diff --git ${side("a")} ${side("b")}`,
        `--- ${side("a")}${tab}`,
        `+++ ${side("b")}${tab}`,
      ];
    }
  }
  return [...header, ...hunks, ""].join("\n");
}
