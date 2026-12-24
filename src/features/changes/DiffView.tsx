/** The rows of one diff: virtualized, coloured, with block and line actions. */
import { revealHidden } from "@/git/bytes";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { FileDiff, Selection } from "@/git/patch";
import { t } from "@/i18n/en";
import { cn } from "@/utils/cn";
import { loadHighlighter, markTokens, type Highlighter } from "./highlight";
import { diffRows, type Cell } from "./rows";

export interface DiffActions {
  /** Whether this diff shows what is already included in the commit. */
  staged: boolean;
  include(selection: Selection[]): void;
  /** Absent where single blocks cannot be discarded. */
  discard?: (selection: Selection[], lines: number) => void;
}

const MAX_SHOWN = 2000;

const TINT = { add: "bg-git-added/15", del: "bg-git-deleted/15", context: "" };
const MARK = { add: "bg-git-added/35", del: "bg-git-deleted/35", context: "" };
const SIGN = { add: "+", del: "-", context: "" };

function Code({ cell, highlight }: { cell: Cell; highlight: Highlighter | null }) {
  const { line, words } = cell;
  const long = line.text.length > MAX_SHOWN;
  const text = (long ? line.text.slice(0, MAX_SHOWN) : line.text).replace(/\r$/, "");
  const tokens = markTokens(highlight ? highlight(text) : [{ text }], words);
  return (
    <code
      dir="ltr"
      className="min-w-0 flex-1 font-mono text-mono-md wrap-anywhere whitespace-pre-wrap select-text"
    >
      {tokens.map((token, i) => (
        <span
          key={i}
          className={cn(
            token.className,
            token.changed && ["rounded-xs", MARK[line.type]],
          )}
        >
          {revealHidden(token.text)}
        </span>
      ))}
      {long && <em className="text-on-surface-variant"> {t.diff.cut}</em>}
    </code>
  );
}

export function DiffView({
  file,
  split,
  actions,
}: {
  file: FileDiff;
  split: boolean;
  actions: DiffActions | null;
}) {
  const [highlight, setHighlight] = useState<{ run: Highlighter } | null>(null);
  // Every refresh reads the diff again. A selection stays valid as long as
  // the lines are the same.
  const signature = useMemo(() => JSON.stringify(file.hunks), [file]);
  const [picked, setPicked] = useState({ signature, keys: new Set<string>() });
  const selected = picked.signature === signature ? picked.keys : new Set<string>();
  const rows = useMemo(() => diffRows(file, split), [file, split]);
  const scroller = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 22,
    overscan: 30,
  });

  useEffect(() => {
    let current = true;
    void loadHighlighter(file.path).then(
      (run) => current && setHighlight(run && { run }),
      // Colour is a convenience.
      () => {},
    );
    return () => {
      current = false;
    };
  }, [file.path]);

  function toggle(key: string) {
    const keys = new Set(selected);
    if (!keys.delete(key)) keys.add(key);
    setPicked({ signature, keys });
  }

  function selection(): Selection[] {
    const byHunk = new Map<number, number[]>();
    for (const key of selected) {
      const [hunk, line] = key.split(":").map(Number) as [number, number];
      byHunk.set(hunk, [...(byHunk.get(hunk) ?? []), line]);
    }
    return [...byHunk].map(([hunk, lines]) => ({ hunk, lines }));
  }

  const changed = (hunk: number) =>
    file.hunks[hunk]!.lines.filter((l) => l.type !== "context").length;

  function number(hunk: number, cell: Cell, value: number | undefined) {
    const key = `${hunk}:${cell.index}`;
    const style = "w-12 shrink-0 pe-2 text-end font-mono text-mono-sm tabular-nums";
    if (!actions || cell.line.type === "context" || value === undefined) {
      return <span className={cn(style, "text-on-surface-variant")}>{value}</span>;
    }
    return (
      <button
        type="button"
        aria-pressed={selected.has(key)}
        aria-label={t.diff.selectLine(value, cell.line.type === "add")}
        onClick={() => toggle(key)}
        className={cn(
          style,
          selected.has(key)
            ? "bg-primary-container text-on-primary-container"
            : "text-on-surface-variant hover:bg-surface-highest",
        )}
      >
        {value}
      </button>
    );
  }

  function side(hunk: number, cell: Cell | undefined, old: boolean) {
    if (!cell) return <div className="min-w-0 flex-1 basis-0 bg-surface-low" />;
    const { line } = cell;
    return (
      <div className={cn("flex min-w-0 flex-1 basis-0", TINT[line.type])}>
        {number(hunk, cell, old ? line.oldNumber : line.newNumber)}
        <span className="w-4 shrink-0 text-center font-mono">{SIGN[line.type]}</span>
        <Code cell={cell} highlight={highlight?.run ?? null} />
      </div>
    );
  }

  return (
    <>
      <div
        ref={scroller}
        tabIndex={0}
        className="m-3 min-h-0 flex-1 overflow-y-auto rounded-sm border border-outline-variant bg-surface-lowest"
      >
        <div style={{ height: virtual.getTotalSize() }} className="relative">
          {virtual.getVirtualItems().map((item) => {
            const row = rows[item.index]!;
            return (
              <div
                key={item.key}
                data-index={item.index}
                ref={virtual.measureElement}
                className="absolute inset-x-0 top-0"
                style={{ transform: `translateY(${item.start}px)` }}
              >
                {row.type === "hunk" ? (
                  <div className="flex items-center gap-2 border-y border-outline-variant bg-surface-container px-3 py-1">
                    <span className="min-w-0 flex-1 truncate font-mono text-mono-sm text-primary">
                      {row.header}
                    </span>
                    {actions && (
                      <Button onClick={() => actions.include([{ hunk: row.hunk }])}>
                        {actions.staged ? t.diff.removeHunk : t.diff.includeHunk}
                      </Button>
                    )}
                    {actions?.discard && (
                      <Button
                        variant="ghost"
                        onClick={() =>
                          actions.discard!([{ hunk: row.hunk }], changed(row.hunk))
                        }
                      >
                        {t.diff.discardHunk}
                      </Button>
                    )}
                  </div>
                ) : row.type === "line" ? (
                  <div className={cn("flex py-px", TINT[row.cell.line.type])}>
                    {number(row.hunk, row.cell, row.cell.line.oldNumber)}
                    {number(row.hunk, row.cell, row.cell.line.newNumber)}
                    <span className="w-5 shrink-0 text-center font-mono">
                      {SIGN[row.cell.line.type]}
                    </span>
                    <Code cell={row.cell} highlight={highlight?.run ?? null} />
                  </div>
                ) : (
                  <div className="flex gap-px py-px">
                    {side(row.hunk, row.left, true)}
                    {side(row.hunk, row.right, false)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {actions && selected.size > 0 && (
        <div className="flex shrink-0 flex-wrap gap-2 border-t border-outline-variant p-3">
          <Button variant="primary" onClick={() => actions.include(selection())}>
            {actions.staged
              ? t.diff.removeLines(selected.size)
              : t.diff.includeLines(selected.size)}
          </Button>
          {actions.discard && (
            <Button onClick={() => actions.discard!(selection(), selected.size)}>
              {t.diff.discardLines(selected.size)}
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => setPicked({ signature, keys: new Set() })}
          >
            {t.diff.clear}
          </Button>
        </div>
      )}
    </>
  );
}
