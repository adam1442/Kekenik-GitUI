import { useVirtualizer } from "@tanstack/react-virtual";
import { CircleCheck, RotateCw } from "lucide-react";
import { useRef } from "react";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import type { ChangeKind, FileChange } from "@/git/types";
import { displayPath } from "@/git/bytes";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { cn } from "@/utils/cn";

const BADGES: Record<ChangeKind, string> = {
  added: "bg-git-added text-on-git-added",
  untracked: "bg-git-added text-on-git-added",
  modified: "bg-git-modified text-on-git-modified",
  deleted: "bg-git-deleted text-on-git-deleted",
  conflicted: "bg-git-deleted text-on-git-deleted",
  renamed: "bg-git-renamed text-on-git-renamed",
};

const ROW_HEIGHT = 52;

function FileList({ changes }: { changes: FileChange[] }) {
  const scroller = useRef<HTMLUListElement>(null);
  // TanStack Virtual returns unstable functions; this component is not memoised.
  // eslint-disable-next-line react-hooks/incompatible-library
  const rows = useVirtualizer({
    count: changes.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  });
  return (
    <ul ref={scroller} className="min-h-0 flex-1 overflow-y-auto p-2">
      <li style={{ height: rows.getTotalSize() }} className="relative">
        <ul>
          {rows.getVirtualItems().map((row) => {
            const change = changes[row.index]!;
            return (
              <li
                key={change.path}
                className="absolute inset-x-0 top-0 flex items-center gap-3 rounded-sm px-3 hover:bg-surface-high"
                style={{ height: ROW_HEIGHT, transform: `translateY(${row.start}px)` }}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    className="truncate font-mono text-mono-md select-text"
                    title={displayPath(change.path)}
                  >
                    {displayPath(change.path)}
                  </span>
                  {change.originalPath && (
                    <span className="truncate text-body-sm text-on-surface-variant">
                      {t.changes.renamedFrom(displayPath(change.originalPath))}
                    </span>
                  )}
                </span>
                <span
                  className={cn(
                    "rounded-sm px-2 text-label-sm leading-5",
                    BADGES[change.kind],
                  )}
                >
                  {t.changes.status[change.kind]}
                </span>
              </li>
            );
          })}
        </ul>
      </li>
    </ul>
  );
}

export function Changes() {
  const repository = useApp((s) => s.repository)!;
  const busy = useApp((s) => s.busy);
  const { changes } = repository;
  const refresh = (
    <Button
      title={t.changes.refreshHint}
      disabled={busy}
      onClick={() => void useApp.getState().refresh()}
    >
      <RotateCw className="size-4" aria-hidden />
      {t.changes.refresh}
    </Button>
  );
  if (changes.length === 0) {
    return (
      <EmptyState
        icon={CircleCheck}
        title={t.changes.emptyTitle}
        body={t.changes.emptyBody}
      >
        {refresh}
      </EmptyState>
    );
  }
  return (
    <section className="island flex h-full flex-col overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-outline-variant p-4">
        <div>
          <h1 className="text-title-md">{t.changes.title(changes.length)}</h1>
          <p className="text-body-sm text-on-surface-variant">{t.changes.subtitle}</p>
        </div>
        {refresh}
      </header>
      <FileList changes={changes} />
    </section>
  );
}
