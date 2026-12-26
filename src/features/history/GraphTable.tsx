/** The list of commits with the graph: virtualised, keyboard driven. */
import { revealHidden } from "@/git/bytes";
import * as Context from "@radix-ui/react-context-menu";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { Commit } from "@/git";
import { laneVar, type GraphRow } from "@/git/graph";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { useHistory, WORKING } from "@/stores/history";
import { GRAPH_COLUMN, REFS_COLUMN, useSettings } from "@/stores/settings";
import { cn } from "@/utils/cn";
import { useDensity } from "@/utils/density";
import { fullDate, initials, relativeTime, shortHash } from "./format";
import { COMPACT_SCALE, graphContentWidth, GraphCell, ROW_HEIGHT } from "./GraphCell";
import { commitMenu, inCurrentBranch } from "./menu";
import { hasPills, Pills } from "./Pills";

const columns = t.history.columns;
/** Widest graph column chosen automatically. */
const AUTO_GRAPH = 230;
const FIXED = { message: 180, author: 40, time: 84, hash: 76 };

const clamp = (value: number, { min, max }: { min: number; max: number }) =>
  Math.round(Math.min(max, Math.max(min, value)));

function Resizer({
  label,
  width,
  limits,
  onResize,
  onDone,
}: {
  label: string;
  width: number;
  limits: { min: number; max: number };
  onResize: (width: number) => void;
  onDone: () => void;
}) {
  const start = (event: PointerEvent<HTMLDivElement>) => {
    const from = event.clientX;
    const target = event.currentTarget;
    target.setPointerCapture?.(event.pointerId);
    const move = (e: globalThis.PointerEvent) =>
      onResize(clamp(width + e.clientX - from, limits));
    const up = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      onDone();
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
  };
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={limits.min}
      aria-valuemax={limits.max}
      onPointerDown={start}
      onKeyDown={(e) => {
        const step = e.key === "ArrowLeft" ? -20 : e.key === "ArrowRight" ? 20 : 0;
        if (!step) return;
        e.preventDefault();
        onResize(clamp(width + step, limits));
        onDone();
      }}
      className="absolute inset-y-1 end-0 w-1.5 cursor-col-resize touch-none rounded-full border-e border-outline-variant hover:bg-primary/40"
    />
  );
}

export function GraphTable({ highlight }: { highlight: number | null }) {
  const layout = useHistory((s) => s.layout)!;
  const hasMore = useHistory((s) => s.hasMore);
  const selected = useHistory((s) => s.selected);
  const reveal = useHistory((s) => s.reveal);
  const repository = useApp((s) => s.repository)!;
  const refsWidth = useSettings((s) => s.historyRefsWidth);
  const chosenGraph = useSettings((s) => s.historyGraphWidth);
  const rows = layout.rows;

  const scale = useDensity(1, COMPACT_SCALE);
  const rowHeight = ROW_HEIGHT * scale;
  const content = graphContentWidth(layout.width) * scale;
  const graphWidth = chosenGraph || clamp(content, { min: 90, max: AUTO_GRAPH });
  const [scrolled, setScrolled] = useState(0);
  const offset = Math.min(scrolled, Math.max(0, content - graphWidth));
  const [hovered, setHovered] = useState<number | null>(null);
  const [menuRow, setMenuRow] = useState<GraphRow<Commit> | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => rowHeight,
    overscan: 12,
  });
  useEffect(() => virtual.measure(), [rowHeight, virtual]);
  const items = virtual.getVirtualItems();
  const last = items.at(-1)?.index ?? 0;
  const picked = useHistory((s) => s.picked);
  const selectedRow = picked ? rows.find((r) => r.commit.oid === selected) : undefined;
  const active = hovered ?? highlight ?? selectedRow?.line ?? null;

  // Older commits are read before the end is reached.
  useEffect(() => {
    if (hasMore && last > rows.length - 150) void useHistory.getState().loadMore();
  }, [hasMore, last, rows.length]);

  const revealed = useRef(0);
  useEffect(() => {
    if (!reveal || reveal.request === revealed.current) return;
    revealed.current = reveal.request;
    const index = rows.findIndex((r) => r.commit.oid === reveal.oid);
    if (index >= 0) virtual.scrollToIndex(index, { align: "center" });
  }, [reveal, rows, virtual]);

  const move = (event: KeyboardEvent) => {
    const index = rows.findIndex((r) => r.commit.oid === selected);
    const page = Math.max(
      1,
      Math.floor((scroller.current?.clientHeight ?? 0) / rowHeight) - 1,
    );
    const targets: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      PageDown: index + page,
      PageUp: index - page,
      Home: 0,
      End: rows.length - 1,
    };
    if (event.key === "Enter" && index >= 0) {
      document.getElementById("commit-inspector")?.focus();
      return;
    }
    if (!(event.key in targets)) return;
    event.preventDefault();
    const next = Math.min(rows.length - 1, Math.max(0, targets[event.key]!));
    useHistory.getState().select(rows[next]!.commit.oid);
    virtual.scrollToIndex(next);
  };

  const menu =
    menuRow && menuRow.commit.oid !== WORKING
      ? commitMenu(
          menuRow.commit,
          inCurrentBranch(rows, repository.head, menuRow.commit.oid),
        )
      : [];
  const minWidth =
    refsWidth + graphWidth + Object.values(FIXED).reduce((a, b) => a + b, 0);
  const save = () => {
    const { historyRefsWidth, historyGraphWidth, update } = useSettings.getState();
    void update({ historyRefsWidth, historyGraphWidth });
  };

  return (
    // The graph has a direction of its own; messages set theirs with `dir="auto"`.
    <div
      dir="ltr"
      className="h-full overflow-x-auto overflow-y-hidden rounded-md border border-outline-variant bg-surface-lowest"
    >
      <div className="flex h-full flex-col" style={{ minWidth }}>
        <div className="flex h-9 shrink-0 items-center border-b border-outline-variant bg-surface-low text-label-md text-on-surface-variant">
          <div className="relative shrink-0 ps-3" style={{ width: refsWidth }}>
            {columns.refs}
            <Resizer
              label={columns.resizeRefs}
              width={refsWidth}
              limits={REFS_COLUMN}
              onResize={(historyRefsWidth) => useSettings.setState({ historyRefsWidth })}
              onDone={save}
            />
          </div>
          <div className="relative shrink-0 ps-3" style={{ width: graphWidth }}>
            {columns.graph}
            <Resizer
              label={columns.resizeGraph}
              width={graphWidth}
              limits={GRAPH_COLUMN}
              onResize={(historyGraphWidth) =>
                useSettings.setState({ historyGraphWidth })
              }
              onDone={save}
            />
          </div>
          <div className="min-w-0 flex-1 ps-3">{columns.message}</div>
          <div className="shrink-0 overflow-hidden" style={{ width: FIXED.author }}>
            <span className="sr-only">{columns.author}</span>
          </div>
          <div className="shrink-0 text-end" style={{ width: FIXED.time }}>
            {columns.time}
          </div>
          <div className="shrink-0 pe-3 text-end" style={{ width: FIXED.hash }}>
            {columns.hash}
          </div>
        </div>
        <Context.Root>
          <Context.Trigger asChild>
            <div
              ref={scroller}
              role="listbox"
              tabIndex={0}
              aria-label={t.history.list}
              aria-activedescendant={selected ? `commit-${selected}` : undefined}
              onKeyDown={move}
              onContextMenu={(e) => {
                // From the keyboard the event comes from the list, not a row.
                if (e.target !== e.currentTarget) return;
                setMenuRow(rows.find((r) => r.commit.oid === selected) ?? null);
              }}
              onMouseLeave={() => setHovered(null)}
              onWheel={(e) => {
                if (e.shiftKey && bar.current)
                  bar.current.scrollLeft += e.deltaY || e.deltaX;
              }}
              className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset"
            >
              <div className="relative" style={{ height: virtual.getTotalSize() }}>
                {items.map((item) => {
                  const row = rows[item.index]!;
                  const { commit } = row;
                  const working = commit.oid === WORKING;
                  const isSelected = commit.oid === selected;
                  const pills = !working && hasPills(commit);
                  return (
                    <div
                      key={commit.oid}
                      id={`commit-${commit.oid}`}
                      role="option"
                      aria-selected={isSelected}
                      data-lane={row.lane}
                      onClick={() => useHistory.getState().select(commit.oid)}
                      onContextMenu={() => {
                        useHistory.getState().select(commit.oid);
                        setMenuRow(row);
                      }}
                      onMouseEnter={() => setHovered(row.line)}
                      className={cn(
                        "absolute inset-x-0 flex cursor-pointer items-center border-b border-outline-variant/40",
                        isSelected
                          ? "bg-secondary-container text-on-secondary-container"
                          : "hover:bg-surface-high",
                      )}
                      style={{ top: item.start, height: rowHeight }}
                    >
                      {isSelected && (
                        <span className="absolute inset-y-0 start-0 w-0.5 bg-primary" />
                      )}
                      <div
                        className="flex h-full shrink-0 items-center gap-1 overflow-hidden ps-3"
                        style={{ width: refsWidth }}
                      >
                        {pills && (
                          <>
                            <Pills commit={commit} color={row.color} />
                            <span
                              className="h-[1.5px] min-w-0 flex-1 opacity-70"
                              style={{ background: laneVar(row.color) }}
                            />
                          </>
                        )}
                      </div>
                      <GraphCell
                        row={row}
                        previous={rows[item.index - 1]}
                        width={graphWidth}
                        offset={offset}
                        highlight={active}
                        working={working}
                        shallow={commit.refs.includes("grafted")}
                        connected={pills}
                        scale={scale}
                      />
                      <div className="min-w-0 flex-1 truncate ps-3" dir="auto">
                        {working ? (
                          <span className="italic">
                            <strong>{t.history.working}</strong> ·{" "}
                            {t.history.workingHint(repository.changes.length)}
                          </span>
                        ) : (
                          <span title={revealHidden(commit.subject)}>
                            {revealHidden(commit.subject)}
                          </span>
                        )}
                      </div>
                      {!working && (
                        <>
                          <div
                            className="flex shrink-0 justify-center"
                            style={{ width: FIXED.author }}
                          >
                            <span
                              title={commit.authorName}
                              className="grid size-6 place-items-center rounded-full border border-outline-variant bg-surface-highest text-[10px] font-bold text-on-surface"
                            >
                              {initials(commit.authorName)}
                            </span>
                          </div>
                          <time
                            className="shrink-0 truncate text-end text-body-sm opacity-80"
                            title={fullDate(commit.authorDate)}
                            style={{ width: FIXED.time }}
                          >
                            {relativeTime(commit.authorDate)}
                          </time>
                          <code
                            className="shrink-0 pe-3 text-end font-mono text-mono-md opacity-80"
                            style={{ width: FIXED.hash }}
                          >
                            {shortHash(commit.oid)}
                          </code>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </Context.Trigger>
          {menu.length > 0 && (
            <Context.Portal>
              <Context.Content
                collisionPadding={8}
                className="z-50 w-72 rounded-md border border-outline-variant bg-surface-high p-1 shadow-2xl"
              >
                {menu.map((item) => (
                  <Context.Item
                    key={item.id}
                    onSelect={item.run}
                    className="flex items-start gap-2 rounded-sm px-3 py-2 outline-none data-highlighted:bg-secondary-container data-highlighted:text-on-secondary-container"
                  >
                    <item.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-label-md">{item.label}</span>
                      <span className="text-body-sm opacity-75">{item.hint}</span>
                    </span>
                  </Context.Item>
                ))}
              </Context.Content>
            </Context.Portal>
          )}
        </Context.Root>
        {content > graphWidth && (
          <div className="flex shrink-0 border-t border-outline-variant">
            <div style={{ width: refsWidth }} />
            <div
              ref={bar}
              role="scrollbar"
              aria-label={columns.scrollGraph}
              aria-controls="commit-inspector"
              aria-orientation="horizontal"
              aria-valuenow={offset}
              tabIndex={0}
              className="overflow-x-auto"
              style={{ width: graphWidth }}
              onScroll={(e) => setScrolled(e.currentTarget.scrollLeft)}
            >
              <div className="h-px" style={{ width: content }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
