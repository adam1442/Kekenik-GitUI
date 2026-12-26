import {
  Activity,
  Archive,
  FilePen,
  GitBranch,
  GraduationCap,
  PanelLeftClose,
  PanelLeftOpen,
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
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const toggle = collapsed ? t.sidebar.expand : t.sidebar.collapse;
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;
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
              aria-label={collapsed ? t.views[id].label : undefined}
              title={collapsed ? t.views[id].label : undefined}
              onClick={() => useApp.getState().setView(id)}
              className={cn(
                "relative flex items-center gap-2 rounded-sm border py-2 text-start transition-colors tiny:py-1",
                collapsed ? "justify-center px-0" : "px-3",
                active
                  ? "border-primary/40 bg-secondary-container text-on-secondary-container"
                  : "border-transparent text-on-surface-variant hover:bg-surface-high",
              )}
            >
              <Icon
                className={cn("size-4.5 shrink-0", active && "text-primary")}
                aria-hidden
              />
              <span className={cn("flex min-w-0 flex-1 flex-col", collapsed && "hidden")}>
                <span className="text-label-lg">{t.views[id].label}</span>
                <span className="truncate text-body-sm tiny:sr-only">
                  {id === "changes" && conflicts
                    ? t.sidebar.resolve(conflicts)
                    : t.views[id].hint}
                </span>
              </span>
              {!!counts[id] && (
                <span
                  className={cn(
                    "min-w-6 rounded-full bg-surface-highest px-2 text-center text-label-sm leading-5 text-on-surface tabular-nums",
                    collapsed && "absolute -end-1 -top-1 min-w-4 px-1 leading-4",
                  )}
                >
                  {counts[id]}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      <div className="flex flex-col gap-2">
        {guides && !collapsed && (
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
        <button
          type="button"
          aria-label={toggle}
          title={toggle}
          onClick={() =>
            void useSettings.getState().update({ sidebarCollapsed: !collapsed })
          }
          className={cn(
            "flex items-center gap-2 rounded-sm py-2 text-on-surface-variant hover:bg-surface-high tiny:py-1",
            collapsed ? "justify-center" : "px-3",
          )}
        >
          <Toggle className="size-4.5 shrink-0" aria-hidden />
          {!collapsed && <span className="text-label-md">{toggle}</span>}
        </button>
      </div>
    </aside>
  );
}
