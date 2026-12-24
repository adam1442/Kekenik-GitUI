import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronDown,
  CloudUpload,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";
import { syncState, type SyncKind, type SyncState } from "@/app/sync-state";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { RepositorySnapshot } from "@/git/types";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { useChanges } from "@/stores/changes";
import { useSettings } from "@/stores/settings";
import { cn } from "@/utils/cn";
import { fetchUpdates, pullChanges, pushChanges, syncBoth } from "./operations";

const ACTIONS: Record<Exclude<SyncKind, "none">, [LucideIcon, () => void]> = {
  "publish-repo": [CloudUpload, () => useApp.getState().showDialog({ kind: "publish" })],
  "publish-branch": [CloudUpload, () => void pushChanges()],
  fetch: [RefreshCw, () => void fetchUpdates()],
  pull: [ArrowDownToLine, () => void pullChanges()],
  push: [ArrowUpFromLine, () => void pushChanges()],
  sync: [RefreshCw, () => void syncBoth()],
};

export function syncLabel({ kind, remote }: SyncState) {
  if (kind === "publish-repo") return t.sync.publishRepo;
  if (kind === "publish-branch") return t.sync.publishBranch;
  return kind === "none" ? "" : t.sync[kind](remote ?? "");
}

const counts = (ahead: number, behind: number) =>
  [ahead && `↑${ahead}`, behind && `↓${behind}`].filter(Boolean).join(" ");

export function SyncButton({ repository }: { repository: RepositorySnapshot }) {
  const syncing = useChanges((s) => s.syncing);
  const pullMode = useSettings((s) => s.pullMode);
  const state = syncState(repository);
  const { kind, ahead, behind, remote } = state;
  if (kind === "none") return null;
  const [Icon, run] = ACTIONS[kind];
  const item = (
    action: Exclude<SyncKind, "none">,
    onSelect = ACTIONS[action][1],
    count = "",
  ) => (
    <DropdownMenuItem
      key={action}
      label={`${syncLabel({ ...state, kind: action })} ${count}`}
      hint={t.sync.hints[action]}
      onSelect={onSelect}
    />
  );
  return (
    <div className="flex">
      <button
        type="button"
        title={t.sync.hints[kind]}
        disabled={syncing}
        onClick={run}
        className="inline-flex h-7 items-center gap-2 rounded-s-sm border border-primary/50 bg-surface-high px-3 text-label-md hover:bg-surface-highest disabled:opacity-60"
      >
        <Icon
          className={cn("size-4 text-primary", syncing && "motion-safe:animate-spin")}
          aria-hidden
        />
        <span>{syncLabel(state)}</span>
        {(ahead > 0 || behind > 0) && (
          <span className="rounded-sm bg-surface-lowest px-1.5 font-mono text-mono-sm text-primary tabular-nums">
            {counts(ahead, behind)}
          </span>
        )}
      </button>
      {remote && (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t.sync.more}
            disabled={syncing}
            className="inline-flex h-7 items-center rounded-e-sm border border-s-0 border-primary/50 bg-surface-high px-1 hover:bg-surface-highest"
          >
            <ChevronDown className="size-4" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {kind === "publish-branch" && item("publish-branch")}
            {ahead > 0 && behind > 0 && item("sync", undefined, counts(ahead, behind))}
            {repository.upstream && item("pull", undefined, counts(0, behind))}
            {repository.upstream && item("push", undefined, counts(ahead, 0))}
            {item("fetch")}
            <Menu.Separator className="my-1 border-t border-outline-variant" />
            <DropdownMenuLabel>{t.sync.how}</DropdownMenuLabel>
            {(["ff-only", "merge", "rebase"] as const).map((mode) => (
              <DropdownMenuItem
                key={mode}
                role="menuitemradio"
                aria-checked={pullMode === mode}
                label={t.sync.modes[mode].label}
                hint={t.sync.modes[mode].hint}
                icon={
                  <Check
                    className={cn("mt-0.5 size-4", pullMode !== mode && "invisible")}
                    aria-hidden
                  />
                }
                onSelect={() => void useSettings.getState().update({ pullMode: mode })}
              />
            ))}
            {repository.upstream && behind > 0 && (
              <>
                <Menu.Separator className="my-1 border-t border-outline-variant" />
                <DropdownMenuLabel>{t.sync.advanced}</DropdownMenuLabel>
                <DropdownMenuItem
                  label={t.sync.force}
                  hint={t.sync.forceHint}
                  onSelect={() => useChanges.getState().show({ kind: "force-push" })}
                />
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
