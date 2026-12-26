import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef, useState } from "react";
import { InlineError } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/button";
import { input } from "@/features/settings/card";
import type { GitHubRepository, RepositoryFilter } from "@/github/api";
import { t } from "@/i18n/en";
import type { Platform } from "@/platform/types";
import { useGitHub } from "@/stores/github";
import { cn } from "@/utils/cn";
import { useDensity } from "@/utils/density";

const ROW = 60;
const date = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

export function RepositoryList({
  platform,
  filter,
  selected,
  onSelect,
}: {
  platform: Platform;
  filter: RepositoryFilter;
  selected: string;
  onSelect: (repository: GitHubRepository) => void;
}) {
  const list = useGitHub((s) => s.lists[filter]);
  const loading = useGitHub((s) => s.loading);
  const error = useGitHub((s) => s.listError);
  const [query, setQuery] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const copy = t.clone;
  const needle = query.trim().toLowerCase();

  // Loads the first page; a search needs all of them to be complete.
  useEffect(() => {
    if (loading || error) return;
    if (!list || (needle && list.more)) {
      void useGitHub.getState().load(platform, filter, Boolean(needle));
    }
  }, [platform, filter, needle, list, loading, error]);

  const items = (list?.items ?? []).filter((r) =>
    r.fullName.toLowerCase().includes(needle),
  );
  const rowHeight = useDensity(ROW, 48);
  // eslint-disable-next-line react-hooks/incompatible-library
  const rows = useVirtualizer({
    count: items.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => rowHeight,
    initialRect: { width: 600, height: 400 },
    overscan: 8,
  });
  useEffect(() => rows.measure(), [rowHeight, rows]);

  return (
    <>
      <input
        type="search"
        className={input}
        aria-label={copy.search}
        placeholder={copy.search}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <InlineError error={error} />
      {error && (
        <Button
          className="self-start"
          onClick={() => useGitHub.setState({ listError: null })}
        >
          {copy.retry}
        </Button>
      )}
      <div
        ref={scroller}
        role="radiogroup"
        aria-label={copy.list}
        className="min-h-32 flex-1 overflow-y-auto rounded-sm border border-outline-variant bg-surface-lowest"
      >
        <div className="relative" style={{ height: rows.getTotalSize() }}>
          {rows.getVirtualItems().map((row) => {
            const repository = items[row.index]!;
            const checked = repository.cloneUrl === selected;
            return (
              <button
                key={repository.fullName}
                type="button"
                role="radio"
                aria-checked={checked}
                className={cn(
                  "absolute inset-x-0 flex items-center gap-3 border-b border-outline-variant px-4 text-start hover:bg-surface-high",
                  checked && "bg-secondary-container hover:bg-secondary-container",
                )}
                style={{ top: row.start, height: rowHeight }}
                onClick={() => onSelect(repository)}
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-4 shrink-0 rounded-full border",
                    checked ? "border-[5px] border-primary" : "border-outline",
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-mono text-mono-sm" dir="ltr">
                      {repository.fullName}
                    </span>
                    <span className="rounded-sm bg-surface-high px-1.5 text-label-sm">
                      {repository.private ? copy.private : copy.public}
                    </span>
                  </span>
                  <span className="block truncate text-body-sm text-on-surface-variant">
                    {repository.description}
                  </span>
                </span>
                <span className="shrink-0 text-body-sm text-on-surface-variant">
                  {repository.language}
                </span>
                {repository.updatedAt && (
                  <span className="shrink-0 text-body-sm text-on-surface-variant">
                    {date.format(new Date(repository.updatedAt))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {(loading || (list && items.length === 0)) && (
          <p role="status" className="p-4 text-body-sm text-on-surface-variant">
            {loading ? copy.loading : copy.empty}
          </p>
        )}
      </div>
      {list?.more && !needle && (
        <Button
          className="self-center"
          disabled={loading}
          onClick={() => void useGitHub.getState().load(platform, filter)}
        >
          {copy.more}
        </Button>
      )}
    </>
  );
}
