import { GitBranch } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { cn } from "@/utils/cn";

export function Branches() {
  const repository = useApp((s) => s.repository)!;
  const { branches, branch } = repository;
  if (branches.length === 0) {
    return (
      <EmptyState
        icon={GitBranch}
        title={t.branches.emptyTitle}
        body={t.branches.emptyBody}
      />
    );
  }
  return (
    <section className="island flex h-full flex-col overflow-hidden">
      <header className="border-b border-outline-variant p-4">
        <h1 className="text-title-md">{t.branches.title}</h1>
        <p className="text-body-sm text-on-surface-variant">{t.branches.subtitle}</p>
      </header>
      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {branches.map((name) => (
          <li
            key={name}
            className={cn(
              "flex items-center gap-3 rounded-sm px-3 py-2",
              name === branch && "bg-secondary-container text-on-secondary-container",
            )}
          >
            <GitBranch className="size-4" aria-hidden />
            <span className="min-w-0 flex-1 truncate font-mono text-mono-md select-text">
              {name}
            </span>
            {name === branch && (
              <span className="text-label-sm">{t.branches.current}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
