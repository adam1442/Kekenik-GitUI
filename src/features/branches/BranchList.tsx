/** Local and server branches. A row can be dragged onto another to merge. */
import { ChevronRight } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import { isProtectedName, mergeName, type Overview } from "@/git/overview";
import type { Ref } from "@/git/types";
import { relativeTime } from "@/features/history/format";
import { t } from "@/i18n/en";
import { cn } from "@/utils/cn";
import { confirmMerge } from "./actions";

const words = t.branches;
const DOTS = [
  "bg-branch-main",
  "bg-branch-develop",
  "bg-branch-feat-a",
  "bg-branch-feat-b",
  "bg-branch-feat-c",
];
export const dotColor = (name: string) =>
  DOTS[[...name].reduce((n, c) => n + c.codePointAt(0)!, 0) % DOTS.length];

const Badge = ({
  text,
  title,
  tone,
}: {
  text: string;
  title?: string;
  tone?: string;
}) => (
  <span
    title={title}
    className={cn(
      "rounded-full bg-surface-highest px-2 text-label-sm leading-5 text-on-surface-variant",
      tone,
    )}
  >
    {text}
  </span>
);

interface Drag {
  from: Ref;
  x: number;
  y: number;
  /** The pointer has moved far enough to be a drag, not a click. */
  active: boolean;
  over: string | null;
}

function Row(props: {
  item: Ref;
  overview: Overview;
  selected: string | undefined;
  target: boolean;
  onSelect: (fullName: string) => void;
  onMenu: (ref: Ref, x: number, y: number) => void;
  onDragStart: (event: PointerEvent, ref: Ref) => void;
}) {
  const {
    item: branch,
    overview,
    selected,
    target,
    onSelect,
    onMenu,
    onDragStart,
  } = props;
  const merged = overview.merged.has(branch.fullName) && !branch.current;
  const active = branch.fullName === selected;
  const meta = [
    words.updated(relativeTime(branch.date)),
    branch.ahead ? words.toUpload(branch.ahead) : "",
    branch.behind ? words.toDownload(branch.behind) : "",
    merged && !isProtectedName(branch.name) && branch.type === "branch"
      ? words.safeToDelete
      : "",
  ];
  return (
    <li>
      <button
        type="button"
        data-drop-branch={branch.type === "branch" ? branch.fullName : undefined}
        aria-pressed={active}
        onClick={() => onSelect(branch.fullName)}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu(branch, e.clientX, e.clientY);
        }}
        onPointerDown={(e) => onDragStart(e, branch)}
        className={cn(
          "flex w-full items-center gap-3 rounded-sm border px-3 py-2 text-start",
          active
            ? "border-primary/60 bg-secondary-container text-on-secondary-container"
            : "border-outline-variant bg-surface-container hover:bg-surface-high",
          target && "border-primary border-dashed",
        )}
      >
        <span
          className={cn("size-3 shrink-0 rounded-full", dotColor(branch.name))}
          aria-hidden
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate font-mono text-mono-md" dir="ltr">
              {branch.name}
            </span>
            {branch.current && <Badge text={words.current} />}
            {branch.type === "branch" && isProtectedName(branch.name) && (
              <Badge text={words.protected} title={words.protectedHint} />
            )}
            {merged && (
              <Badge text={words.merged} title={words.mergedHint} tone="text-git-added" />
            )}
            {branch.gone && <Badge text={words.gone} tone="text-git-modified" />}
          </span>
          <span className="truncate text-body-sm text-on-surface-variant">
            {meta.filter(Boolean).join(" · ")}
          </span>
        </span>
        {active && <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />}
      </button>
    </li>
  );
}

export function BranchList(props: {
  branches: Ref[];
  overview: Overview;
  selected: string | undefined;
  onSelect: (fullName: string) => void;
  onMenu: (ref: Ref, x: number, y: number) => void;
}) {
  const { branches, overview, selected, onSelect, onMenu } = props;
  // The desktop shell owns file drops, so HTML drag and drop is not available.
  const [drag, setDrag] = useState<Drag | null>(null);
  const moved = useRef(false);

  const start = (event: PointerEvent, from: Ref) => {
    if (event.button !== 0) return;
    setDrag({ from, x: event.clientX, y: event.clientY, active: false, over: null });
  };
  const move = (event: PointerEvent) => {
    if (!drag) return;
    const far = Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8;
    if (!drag.active && !far) return;
    if (!drag.active) event.currentTarget.setPointerCapture?.(event.pointerId);
    moved.current = true;
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-drop-branch]")?.dataset.dropBranch;
    setDrag({ ...drag, active: true, over: target ?? null });
  };
  const end = () => {
    if (drag?.active && drag.over && drag.over !== drag.from.fullName) {
      // Only local branches can receive commits.
      const into = branches.find((b) => b.fullName === drag.over);
      if (into) confirmMerge(mergeName(drag.from, overview.refs), into.name);
    }
    setDrag(null);
  };

  return (
    <div
      className="min-h-0 flex-1 overflow-y-auto p-3 select-none"
      // A drag that ends on a row must not also select it.
      onClickCapture={(e) => moved.current && e.stopPropagation()}
      onPointerDownCapture={() => (moved.current = false)}
      onPointerMove={move}
      onPointerUp={end}
      onPointerLeave={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
    >
      {(["branch", "remote"] as const).map((type) => {
        const group = branches.filter((b) => b.type === type);
        if (!group.length) return null;
        return (
          <div key={type} className="mb-3">
            <h2 className="mb-1 text-label-sm text-on-surface-variant">
              {type === "branch" ? words.local : words.remote}
            </h2>
            <ul className="flex flex-col gap-1">
              {group.map((item) => (
                <Row
                  key={item.fullName}
                  item={item}
                  overview={overview}
                  selected={selected}
                  target={Boolean(drag?.active && drag.over === item.fullName)}
                  onSelect={onSelect}
                  onMenu={onMenu}
                  onDragStart={start}
                />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
