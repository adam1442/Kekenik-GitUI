import {
  Activity,
  Archive,
  FilePen,
  GitBranch,
  GraduationCap,
  SlidersHorizontal,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { t } from "@/i18n/en";
import { useApp, VIEWS, type View } from "@/stores/app";
import { useRepoState } from "@/stores/repo-state";
import { useSettings } from "@/stores/settings";
import { cn } from "@/utils/cn";

export const VIEW_ICONS: Record<View, LucideIcon> = {
  changes: FilePen,
  history: Activity,
  branches: GitBranch,
  stashes: Archive,
  settings: SlidersHorizontal,
  tools: Wrench,
};

export function Sidebar() {
  const view = useApp((s) => s.view);
  const repository = useApp((s) => s.repository);
  const guides = useSettings((s) => s.guides);
  const stashes = useRepoState((s) =>
    s.path === repository?.path ? s.stashes.length : 0,
  );
  const conflicts = repository?.changes.filter((c) => c.kind === "conflicted").length;
  const counts: Partial<Record<View, number>> = {
    changes: repository?.changes.length,
    branches: repository?.branches.length,
    stashes,
  };
  return (
    <aside className="island flex h-full flex-col justify-between gap-3 overflow-y-auto p-2">
      <nav aria-label={t.sidebar.navigation} className="flex flex-col gap-1">
        {VIEWS.map((id) => {
          const Icon = VIEW_ICONS[id];
          const active = id === view;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => useApp.getState().setView(id)}
              className={cn(
                "flex items-center gap-2 rounded-sm border px-3 py-2 text-start transition-colors tiny:py-1",
                active
                  ? "border-primary/40 bg-secondary-container text-on-secondary-container"
                  : "border-transparent text-on-surface-variant hover:bg-surface-high",
              )}
            >
              <Icon
                className={cn("size-4.5 shrink-0", active && "text-primary")}
                aria-hidden
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-label-lg">{t.views[id].label}</span>
                <span className="truncate text-body-sm tiny:sr-only">
                  {id === "changes" && conflicts
                    ? t.sidebar.resolve(conflicts)
                    : t.views[id].hint}
                </span>
              </span>
              {!!counts[id] && (
                <span className="min-w-6 rounded-full bg-surface-highest px-2 text-center text-label-sm leading-5 text-on-surface tabular-nums">
                  {counts[id]}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      {guides && (
        <div className="rounded-sm border border-outline-variant bg-surface-container p-3 tiny:hidden">
          <p className="flex items-center gap-2 text-label-md">
            <GraduationCap className="size-4 text-primary" aria-hidden />
            {t.sidebar.guidesTitle}
          </p>
          <p className="mt-1 text-body-sm text-on-surface-variant">
            {t.sidebar.guidesBody}
          </p>
        </div>
      )}
    </aside>
  );
}
