/**
 * Conflict markers in the work tree file, and who the two sides are.
 *
 * Choices are applied to the file as Git wrote it, not to the stored versions,
 * so line endings, byte order mark and unusual bytes stay exactly as they were.
 */
import { listRefs } from "./branches";
import { resolve } from "./exec";
import { log, reflog } from "./history";
import type { Operation, Repo } from "./types";

export interface ConflictBlock {
  type: "conflict";
  /** Text between the markers, line endings included. */
  ours: string;
  theirs: string;
  /** The block as it is, markers included. */
  raw: string;
  /** First line of the block in the file, starting at 1. */
  line: number;
}
export type Segment = { type: "text"; text: string } | ConflictBlock;
export type Choice = "ours" | "theirs" | "both";

/** Lines that keep their own terminator. */
const splitLines = (text: string) => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];

export function parseConflicts(text: string): Segment[] {
  const lines = splitLines(text);
  const segments: Segment[] = [];
  let plain = "";
  for (let i = 0; i < lines.length; i++) {
    const open = /^(<{7,})( |\r?\n?$)/.exec(lines[i]!)?.[1]?.length;
    if (!open) {
      plain += lines[i];
      continue;
    }
    const marker = (char: string, line: string) =>
      new RegExp(`^\\${char}{${open}}( |\\r?\\n?$)`).test(line);
    let part: "ours" | "base" | "theirs" = "ours";
    const content = { ours: "", base: "", theirs: "" };
    let end = i + 1;
    for (; end < lines.length; end++) {
      const line = lines[end]!;
      if (part === "ours" && marker("|", line)) part = "base";
      else if (part !== "theirs" && marker("=", line)) part = "theirs";
      else if (part === "theirs" && marker(">", line)) break;
      else content[part] += line;
    }
    if (end === lines.length) {
      // An opening marker without its end is ordinary text.
      plain += lines[i];
      continue;
    }
    if (plain) segments.push({ type: "text", text: plain });
    plain = "";
    segments.push({
      type: "conflict",
      ours: content.ours,
      theirs: content.theirs,
      raw: lines.slice(i, end + 1).join(""),
      line: i + 1,
    });
    i = end;
  }
  if (plain) segments.push({ type: "text", text: plain });
  return segments;
}

export const conflictBlocks = (text: string) =>
  parseConflicts(text).filter((s): s is ConflictBlock => s.type === "conflict");

/** Replaces the block number `index` (from 0) with the chosen side. */
export function applyChoice(text: string, index: number, choice: Choice): string {
  let seen = 0;
  return parseConflicts(text)
    .map((segment) => {
      if (segment.type === "text") return segment.text;
      if (seen++ !== index) return segment.raw;
      return choice === "both" ? segment.ours + segment.theirs : segment[choice];
    })
    .join("");
}

/**
 * A text box only knows `\n`. Unchanged lines keep their original endings; new
 * or changed lines get the ending most of the file uses.
 */
export function applyEdit(previous: string, edited: string): string {
  const before = splitLines(previous);
  const after = splitLines(edited);
  const bare = (line: string) => line.replace(/\r?\n$/, "");
  const terminated = (line: string) => line.endsWith("\n");
  const same = (a: string, b: string) =>
    bare(a) === bare(b) && terminated(a) === terminated(b);
  let head = 0;
  while (head < before.length && head < after.length && same(before[head]!, after[head]!))
    head++;
  let tail = 0;
  while (
    tail < before.length - head &&
    tail < after.length - head &&
    same(before[before.length - 1 - tail]!, after[after.length - 1 - tail]!)
  )
    tail++;
  const crlf = before.filter((l) => l.endsWith("\r\n")).length;
  const eol = crlf * 2 > before.filter(terminated).length ? "\r\n" : "\n";
  return [
    ...before.slice(0, head),
    ...after.slice(head, after.length - tail).map((l) => l.replace(/\r?\n$/, eol)),
    ...before.slice(before.length - tail),
  ].join("");
}

export interface SideInfo {
  /** Git's name for the side: stage 2 is `ours`, stage 3 is `theirs`. */
  side: "ours" | "theirs";
  /** A branch name or commit; `null` when there is none to show. */
  name: string | null;
}
export interface Sides {
  /** The user's own work, whatever Git calls it. */
  mine: SideInfo;
  other: SideInfo;
}

export async function conflictSides(
  repo: Repo,
  operation: Operation | null,
  currentBranch: string | null,
): Promise<Sides> {
  const refs = await listRefs(repo);
  const nameAt = async (revision: string) => {
    const oid = await resolve(repo, revision);
    if (!oid) return null;
    const at = refs.filter((r) => r.oid === oid);
    const ref = at.find((r) => r.type === "branch") ?? at[0];
    if (ref) return ref.name;
    const [commit] = (await log(repo, { limit: 1, revisions: [oid] })).commits;
    return `${oid.slice(0, 7)} ${commit?.subject ?? ""}`.trim();
  };

  if (operation === "rebase") {
    // Git checks out the target first, so "ours" is not the user's work here.
    const onto = (await reflog(repo, 500))
      .map((e) => /^rebase.*\(start\): checkout (.+)$/.exec(e.message)?.[1])
      .find(Boolean);
    const target = onto?.replace(/^refs\/(heads|remotes)\//, "");
    return {
      mine: { side: "theirs", name: await nameAt("ORIG_HEAD") },
      other: {
        side: "ours",
        name:
          target && /^[0-9a-f]{40,}$/.test(target)
            ? await nameAt(target)
            : (target ?? null),
      },
    };
  }
  const heads = {
    merge: "MERGE_HEAD",
    "cherry-pick": "CHERRY_PICK_HEAD",
    revert: "REVERT_HEAD",
  };
  return {
    mine: { side: "ours", name: currentBranch },
    other: { side: "theirs", name: operation ? await nameAt(heads[operation]) : null },
  };
}
