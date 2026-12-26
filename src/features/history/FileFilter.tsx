/** Counts of new, modified and deleted files, which also filter the list. */
import {
  ArrowRightLeft,
  FileMinus2,
  FilePen,
  FilePlus2,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import type { ChangeKind } from "@/git/types";
import { t } from "@/i18n/en";
import { cn } from "@/utils/cn";

export type FileGroup = keyof typeof t.inspector.filters;

export const groupOf = (kind: ChangeKind): FileGroup =>
  kind === "untracked" ? "added" : kind;

const GROUPS: { id: FileGroup; icon: LucideIcon; color: string; always: boolean }[] = [
  { id: "added", icon: FilePlus2, color: "text-git-added", always: true },
  { id: "modified", icon: FilePen, color: "text-git-modified", always: true },
  { id: "deleted", icon: FileMinus2, color: "text-git-deleted", always: true },
  { id: "renamed", icon: ArrowRightLeft, color: "text-git-renamed", always: false },
  { id: "conflicted", icon: TriangleAlert, color: "text-git-deleted", always: false },
];

export function FileFilter({
  kinds,
  value,
  onChange,
}: {
  kinds: ChangeKind[];
  value: FileGroup | null;
  onChange: (value: FileGroup | null) => void;
}) {
  return (
    <div
      role="group"
      aria-label={t.inspector.filterFiles}
      className="flex flex-wrap gap-1.5"
    >
      {GROUPS.map(({ id, icon: Icon, color, always }) => {
        const count = kinds.filter((kind) => groupOf(kind) === id).length;
        if (!count && !always) return null;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            disabled={!count}
            // A second press shows every file again.
            onClick={() => onChange(value === id ? null : id)}
            className={cn(
              "flex items-center gap-1.5 rounded-sm border px-2 py-1 text-label-sm disabled:opacity-40",
              value === id
                ? "border-primary bg-secondary-container text-on-secondary-container"
                : "border-outline-variant enabled:hover:bg-surface-high",
            )}
          >
            <Icon className={cn("size-3.5", color)} aria-hidden />
            <span>{t.inspector.filters[id]}</span>
            <strong>{count}</strong>
          </button>
        );
      })}
    </div>
  );
}
