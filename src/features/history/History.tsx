/** The History screen: the graph and the inspector. */
import { useEffect, useState } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { ErrorText } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { useHistory } from "@/stores/history";
import { cn } from "@/utils/cn";
import { CommitDialogs } from "./CommitDialogs";
import { FileChanges } from "./FileChanges";
import { GraphTable } from "./GraphTable";
import { Inspector } from "./Inspector";

const words = t.history;
export function History() {
  const repository = useApp((s) => s.repository)!;
  const layout = useHistory((s) => s.layout);
  const path = useHistory((s) => s.path);
  const loading = useHistory((s) => s.loading);
  const error = useHistory((s) => s.error);
  const opened = useHistory((s) => s.opened);
  const [collapsed, setCollapsed] = useState(false);

  // Every refresh of the project looks for new commits and moved branches.
  useEffect(() => {
    void useHistory.getState().load(repository);
  }, [repository]);

  const rows = path === repository.path ? layout?.rows : undefined;

  return (
    <div
      className="flex h-full min-h-0 flex-col gap-2"
      onKeyDown={(e) => {
        // Dialogs and menus use Escape for themselves.
        if (e.key !== "Escape" || e.defaultPrevented || !opened) return;
        if ((e.target as Element).closest("[role=dialog], [role=menu]")) return;
        useHistory.getState().closeFile();
      }}
    >
      {error && (
        <div
          role="alert"
          className="shrink-0 rounded-md border border-error/60 bg-surface-low p-3"
        >
          <ErrorText error={error} />
          <Button onClick={() => void useHistory.getState().load(repository, true)}>
            {t.gitFixes.retry}
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 gap-2">
        <Group orientation="horizontal" className="min-h-0 min-w-0 flex-1">
          <Panel id="graph" minSize={320}>
            <div className="relative h-full">
              {/* Only hidden, so the graph keeps its scroll position. */}
              <div className={cn("h-full", opened && "invisible")} inert={!!opened}>
                {rows?.length ? (
                  <GraphTable key={repository.path} />
                ) : (
                  <div className="grid h-full place-items-center rounded-md border border-outline-variant bg-surface-lowest p-6 text-center">
                    {loading || (!rows && !error) ? (
                      <p className="text-on-surface-variant">{words.loading}</p>
                    ) : error ? null : (
                      <div>
                        <h2 className="text-title-md">{words.empty}</h2>
                        <p className="text-on-surface-variant">{words.emptyBody}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {opened && (
                <div className="absolute inset-0">
                  <FileChanges
                    key={`${opened.commit.oid}:${opened.file.path}`}
                    commit={opened.commit}
                    file={opened.file}
                  />
                </div>
              )}
            </div>
          </Panel>
          {!collapsed && (
            <>
              <Separator
                aria-label={t.sidebar.resize}
                className="w-2 rounded-full transition-colors hover:bg-primary/40"
              />
              <Panel
                id="inspector"
                defaultSize={340}
                minSize={260}
                maxSize="55%"
                groupResizeBehavior="preserve-pixel-size"
              >
                <Inspector collapsed={false} onToggle={() => setCollapsed(true)} />
              </Panel>
            </>
          )}
        </Group>
        {collapsed && (
          <div className="w-11 shrink-0">
            <Inspector collapsed onToggle={() => setCollapsed(false)} />
          </div>
        )}
      </div>
      <CommitDialogs />
    </div>
  );
}
