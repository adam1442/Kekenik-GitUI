import type { DiffLine, FileDiff } from "@/git/patch";
import { wordDiff, type Range } from "./words";

export interface Cell {
  /** Index into `Hunk.lines`, used to stage single lines. */
  index: number;
  line: DiffLine;
  words?: Range[];
}

export type Row =
  | { type: "hunk"; hunk: number; header: string }
  | { type: "line"; hunk: number; cell: Cell }
  | { type: "pair"; hunk: number; left?: Cell; right?: Cell };

/** Flattens a diff into the rows of the unified or the side-by-side view. */
export function diffRows(file: FileDiff, split: boolean): Row[] {
  const rows: Row[] = [];
  file.hunks.forEach((hunk, h) => {
    rows.push({ type: "hunk", hunk: h, header: hunk.header });
    let removed: Cell[] = [];
    let added: Cell[] = [];
    const flush = () => {
      const count = Math.max(removed.length, added.length);
      for (let i = 0; i < Math.min(removed.length, added.length); i++) {
        const words = wordDiff(removed[i]!.line.text, added[i]!.line.text);
        removed[i]!.words = words?.before;
        added[i]!.words = words?.after;
      }
      if (split) {
        for (let i = 0; i < count; i++) {
          rows.push({ type: "pair", hunk: h, left: removed[i], right: added[i] });
        }
      } else {
        for (const cell of [...removed, ...added]) {
          rows.push({ type: "line", hunk: h, cell });
        }
      }
      removed = [];
      added = [];
    };
    hunk.lines.forEach((line, index) => {
      const cell: Cell = { index, line };
      if (line.type === "del") {
        if (added.length) flush();
        removed.push(cell);
      } else if (line.type === "add") {
        added.push(cell);
      } else {
        flush();
        rows.push(
          split
            ? { type: "pair", hunk: h, left: cell, right: cell }
            : { type: "line", hunk: h, cell },
        );
      }
    });
    flush();
  });
  return rows;
}
