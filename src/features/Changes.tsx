import { CircleCheck, RotateCw } from "lucide-react";
import { useEffect } from "react";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { displayPath } from "@/git/bytes";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { useChanges } from "@/stores/changes";
import { CommitBox } from "./changes/CommitBox";
import { DiffPanel } from "./changes/DiffPanel";
import { Checkbox, FileList } from "./changes/FileList";
import { stageFiles, unstageFiles } from "./changes/operations";
import { useStats } from "./changes/useStats";

export function Changes() {
  const repository = useApp((s) => s.repository)!;
  const busy = useApp((s) => s.busy);
  const filter = useChanges((s) => s.filter);
  const chosen = useChanges((s) => s.selected);
  const stats = useStats(repository);
  const { changes } = repository;
  const needle = filter.trim().toLowerCase();
  const visible = needle
    ? changes.filter((c) => displayPath(c.path).toLowerCase().includes(needle))
    : changes;
  const selected = changes.find((c) => c.path === chosen) ?? visible[0];
  const staged = changes.filter((c) => c.staged).length;
  const all = staged === changes.length && changes.every((c) => !c.unstaged);

  // A filter typed for one project must not hide files of the next one.
  useEffect(() => useChanges.setState({ filter: "", selected: null }), [repository.path]);

  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(17rem,24rem)_minmax(0,1fr)] max-lg:grid-cols-[minmax(14rem,17rem)_minmax(0,1fr)] gap-2">
      <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
        <section className="island flex min-h-52 flex-1 flex-col overflow-hidden tiny:min-h-28">
          <header className="flex flex-col gap-2 border-b border-outline-variant p-4 short:p-2 tiny:py-1">
            <div className="flex items-center gap-3">
              <Checkbox
                checked={changes.length > 0 && all}
                partial={staged > 0 && !all}
                disabled={!changes.length}
                aria-label={t.work.includeAll}
                onChange={() => void (all ? unstageFiles(changes) : stageFiles(changes))}
              />
              <div className="min-w-0 flex-1">
                <h1 className="text-title-md">{t.changes.title(changes.length)}</h1>
                <p
                  className="text-body-sm text-on-surface-variant short:truncate tiny:sr-only"
                  title={t.work.stageHint}
                >
                  {t.work.stageHint}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-secondary-container px-2 text-label-sm leading-5 text-on-secondary-container">
                {t.work.staged(staged)}
              </span>
              <Button
                variant="ghost"
                size="icon"
                title={t.changes.refreshHint}
                aria-label={t.changes.refresh}
                disabled={busy}
                onClick={() => void useApp.getState().refresh()}
              >
                <RotateCw className="size-4" aria-hidden />
              </Button>
            </div>
            {changes.length > 0 && (
              <input
                type="search"
                className="h-7 rounded-sm border border-outline-variant bg-surface-lowest px-2 text-body-sm tiny:hidden"
                aria-label={t.work.filter}
                placeholder={t.work.filter}
                value={filter}
                onChange={(e) => useChanges.setState({ filter: e.target.value })}
              />
            )}
          </header>
          {needle && !visible.length && (
            <p className="p-4 text-on-surface-variant">{t.work.noMatch}</p>
          )}
          <FileList
            repository={repository}
            changes={visible}
            selected={selected?.path ?? null}
            stats={stats}
          />
        </section>
        <CommitBox key={repository.path} repository={repository} />
      </div>
      {selected ? (
        <DiffPanel key={selected.path} change={selected} />
      ) : (
        <EmptyState
          icon={CircleCheck}
          title={t.changes.emptyTitle}
          body={t.changes.emptyBody}
        />
      )}
    </div>
  );
}
