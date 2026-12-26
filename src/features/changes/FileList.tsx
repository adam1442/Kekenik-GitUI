import * as Context from "@radix-ui/react-context-menu";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Archive,
  Copy,
  ExternalLink,
  EyeOff,
  FolderSearch,
  History,
  MoreHorizontal,
  Trash2,
  type LucideIcon,
  UserSearch,
} from "lucide-react";
import { openTool } from "@/stores/tools";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { displayPath } from "@/git/bytes";
import type { NumStat } from "@/git/parse";
import type { ChangeKind, FileChange, RepositorySnapshot } from "@/git/types";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { useChanges } from "@/stores/changes";
import { cn } from "@/utils/cn";
import { useDensity } from "@/utils/density";
import { errorToast, ignore, saveForLater, stageFiles, unstageFiles } from "./operations";

export const BADGES: Record<ChangeKind, string> = {
  added: "bg-git-added text-on-git-added",
  untracked: "bg-git-added text-on-git-added",
  modified: "bg-git-modified text-on-git-modified",
  deleted: "bg-git-deleted text-on-git-deleted",
  conflicted: "bg-git-deleted text-on-git-deleted",
  renamed: "bg-git-renamed text-on-git-renamed",
};

const ROW_HEIGHT = 56;

export function StatusBadge({ kind }: { kind: ChangeKind }) {
  return (
    <span
      className={cn("shrink-0 rounded-sm px-2 text-label-sm leading-5", BADGES[kind])}
    >
      {t.changes.status[kind]}
    </span>
  );
}

export function Checkbox({
  checked,
  partial,
  ...props
}: {
  checked: boolean;
  partial: boolean;
  disabled?: boolean;
  "aria-label": string;
  onChange: () => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    box.current!.indeterminate = partial;
  }, [partial]);
  return (
    <input
      ref={box}
      type="checkbox"
      className="size-4 shrink-0 cursor-pointer accent-primary-container disabled:cursor-default"
      checked={checked}
      {...props}
    />
  );
}

/** Running an editor or the file manager can fail, for example when missing. */
export function showFile(path: string, reveal: boolean) {
  const { platform, repository } = useApp.getState();
  if (!platform || !repository) return;
  void platform.system
    .showFile(repository.path, path, reveal)
    .catch((e) => errorToast(e));
}

interface Item {
  label: string;
  hint: string;
  icon: LucideIcon;
  run: () => void;
}

function menuItems(change: FileChange, repository: RepositorySnapshot): Item[] {
  const copy = t.work.menu;
  const { path, kind, submodule } = change;
  const { isDesktop } = useApp.getState().platform!.system;
  const items: Item[] = [];
  const add = (label: string, hint: string, icon: LucideIcon, run: () => void) =>
    items.push({ label, hint, icon, run });
  if (kind !== "conflicted" && !submodule) {
    add(copy.discard, copy.discardHint, Trash2, () =>
      useChanges.getState().show({ kind: "discard", changes: [change] }),
    );
    if (repository.head !== null) {
      add(copy.stash, copy.stashHint, Archive, () => void saveForLater([change]));
    }
  }
  if (kind === "untracked") {
    add(copy.ignore, copy.ignoreHint, EyeOff, () => void ignore(path));
    const name = path.slice(path.lastIndexOf("/") + 1);
    const dot = name.lastIndexOf(".");
    if (dot > 0) {
      add(
        copy.ignoreType(name.slice(dot)),
        copy.ignoreHint,
        EyeOff,
        () => void ignore(path, true),
      );
    }
  }
  if (isDesktop) {
    if (kind !== "deleted" && !submodule) {
      add(copy.editor, copy.editorHint, ExternalLink, () => showFile(path, false));
    }
    add(copy.reveal, copy.revealHint, FolderSearch, () => showFile(path, true));
  }
  add(copy.copy, copy.copyHint, Copy, () => {
    void navigator.clipboard
      .writeText(displayPath(path))
      .then(() => toast.success(t.work.copied));
  });
  if (kind !== "untracked" && repository.head !== null) {
    add(t.tools.file.blame, t.tools.cards.file.hint, UserSearch, () =>
      openTool("file", { path, tab: "blame" }),
    );
    add(copy.history, copy.historyHint, History, () =>
      useChanges.getState().show({ kind: "history", path }),
    );
  }
  return items;
}

const fileCounts = (change: FileChange, stat?: NumStat) => {
  if (change.kind === "untracked") return t.work.newFile;
  if (stat?.binary) return t.work.binaryFile;
  return stat ? t.work.counts(stat.added, stat.deleted) : "";
};

function Row({
  change,
  stat,
  repository,
  selected,
}: {
  change: FileChange;
  stat?: NumStat;
  repository: RepositorySnapshot;
  selected: boolean;
}) {
  const path = displayPath(change.path);
  const staged = Boolean(change.staged);
  const toggle = () =>
    void (staged && !change.unstaged ? unstageFiles([change]) : stageFiles([change]));
  return (
    <Context.Root>
      <Context.Trigger asChild>
        <div
          className={cn(
            "group flex h-full items-center gap-3 rounded-sm border px-3",
            selected
              ? "border-primary/50 bg-secondary-container text-on-secondary-container"
              : "border-transparent hover:bg-surface-high",
          )}
        >
          <Checkbox
            checked={staged && !change.unstaged}
            partial={staged && Boolean(change.unstaged)}
            disabled={change.kind === "conflicted"}
            aria-label={t.work.include(path)}
            onChange={toggle}
          />
          <button
            type="button"
            tabIndex={-1}
            aria-current={selected || undefined}
            className="flex h-full min-w-0 flex-1 flex-col justify-center text-start"
            onClick={() => useChanges.getState().select(change.path)}
          >
            <span className="w-full truncate font-mono text-mono-md" title={path}>
              {path}
            </span>
            <span className="w-full truncate text-body-sm opacity-75">
              {change.originalPath
                ? t.changes.renamedFrom(displayPath(change.originalPath))
                : fileCounts(change, stat)}
            </span>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t.work.menu.actions(path)}
              className="rounded-sm p-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
            >
              <MoreHorizontal className="size-4" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {menuItems(change, repository).map((item) => (
                <DropdownMenuItem
                  key={item.label}
                  label={item.label}
                  hint={item.hint}
                  icon={<item.icon className="mt-0.5 size-4" aria-hidden />}
                  onSelect={item.run}
                />
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <StatusBadge kind={change.kind} />
        </div>
      </Context.Trigger>
      <Context.Portal>
        <Context.Content className="z-50 w-72 animate-enter rounded-md border border-outline-variant bg-surface-high p-1 shadow-2xl">
          {menuItems(change, repository).map((item) => (
            <Context.Item
              key={item.label}
              onSelect={item.run}
              className="flex cursor-pointer items-start gap-2 rounded-sm px-3 py-2 outline-none data-highlighted:bg-secondary-container data-highlighted:text-on-secondary-container"
            >
              <item.icon className="mt-0.5 size-4" aria-hidden />
              <span className="flex min-w-0 flex-col">
                <span className="text-label-md">{item.label}</span>
                <span className="text-body-sm opacity-75">{item.hint}</span>
              </span>
            </Context.Item>
          ))}
        </Context.Content>
      </Context.Portal>
    </Context.Root>
  );
}

export function FileList({
  repository,
  changes,
  selected,
  stats,
}: {
  repository: RepositorySnapshot;
  /** Already filtered. */
  changes: FileChange[];
  selected: string | null;
  stats: Map<string, NumStat>;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const focus = useChanges((s) => s.focus);
  const rowHeight = useDensity(ROW_HEIGHT, 46);
  // TanStack Virtual returns unstable functions; this component is not memoised.
  // eslint-disable-next-line react-hooks/incompatible-library
  const rows = useVirtualizer({
    count: changes.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => rowHeight,
    overscan: 8,
  });
  useEffect(() => rows.measure(), [rowHeight, rows]);
  useEffect(() => {
    if (focus?.target !== "files") return;
    scroller.current?.focus();
    useChanges.setState({ focus: null });
  }, [focus]);

  function onKeyDown(event: KeyboardEvent) {
    // Keys pressed in a row's menu bubble here through the React portal.
    if (!event.currentTarget.contains(event.target as Node)) return;
    const index = changes.findIndex((c) => c.path === selected);
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step) {
      const next = Math.max(0, Math.min(changes.length - 1, index + step));
      useChanges.getState().select(changes[next]?.path ?? null);
      rows.scrollToIndex(next);
    } else if (event.key === " " && event.target === scroller.current && changes[index]) {
      const change = changes[index];
      if (change.kind !== "conflicted") {
        void (change.unstaged ? stageFiles([change]) : unstageFiles([change]));
      }
    } else return;
    event.preventDefault();
  }

  return (
    <div
      ref={scroller}
      role="group"
      aria-label={t.work.list}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className="min-h-0 flex-1 overflow-y-auto p-2"
    >
      <ul style={{ height: rows.getTotalSize() }} className="relative">
        {rows.getVirtualItems().map((row) => {
          const change = changes[row.index]!;
          return (
            <li
              key={change.path}
              className="absolute inset-x-0 top-0 pb-1"
              style={{ height: rowHeight, transform: `translateY(${row.start}px)` }}
            >
              <Row
                change={change}
                stat={stats.get(change.path)}
                repository={repository}
                selected={change.path === selected}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
