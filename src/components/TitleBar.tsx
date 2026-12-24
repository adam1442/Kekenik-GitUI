import {
  ChevronDown,
  FolderGit2,
  FolderOpen,
  Minus,
  RefreshCw,
  Search,
  Square,
  X,
} from "lucide-react";
import { fetchWithFeedback } from "@/app/actions";
import { repositoryName, defaultRemote } from "@/git/workflows";
import { t } from "@/i18n/en";
import type { System } from "@/platform/types";
import { useApp } from "@/stores/app";
import { cn } from "@/utils/cn";
import { Logo } from "./Logo";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

/** Elements carrying this attribute move the window when dragged. */
const drag = { "data-tauri-drag-region": true };

function RepositorySwitcher({ canOpen }: { canOpen: boolean }) {
  const repository = useApp((s) => s.repository);
  const recent = useApp((s) => s.recent);
  const { pickRepository, openRepository } = useApp.getState();
  if (!canOpen) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button title={t.titleBar.repository} className="min-w-0">
          <FolderOpen className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="max-w-40 truncate">
            {repository?.name ?? t.titleBar.noRepository}
          </span>
          <ChevronDown className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem
          label={t.titleBar.openFolder}
          hint={t.titleBar.openFolderHint}
          icon={<FolderOpen className="mt-0.5 size-4" aria-hidden />}
          onSelect={() => void pickRepository()}
        />
        {recent.length > 0 && <DropdownMenuLabel>{t.titleBar.recent}</DropdownMenuLabel>}
        {recent.map((path) => (
          <DropdownMenuItem
            key={path}
            label={repositoryName(path)}
            hint={path}
            icon={<FolderGit2 className="mt-0.5 size-4" aria-hidden />}
            onSelect={() => void openRepository(path)}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function BranchSwitcher() {
  const repository = useApp((s) => s.repository);
  if (!repository) return null;
  return (
    <Button
      title={t.titleBar.branch}
      className="min-w-0"
      onClick={() => useApp.getState().setView("branches")}
    >
      <span className="size-2.5 shrink-0 rounded-full bg-branch-feat-a" aria-hidden />
      <span className="max-w-44 truncate font-mono text-mono-sm">
        {repository.branch ?? t.titleBar.detached}
      </span>
    </Button>
  );
}

function SyncButton() {
  const repository = useApp((s) => s.repository);
  const fetching = useApp((s) => s.fetching);
  const progress = useApp((s) => s.progress);
  const remote = repository && defaultRemote(repository);
  if (!repository || !remote) return null;
  const { ahead, behind } = repository;
  return (
    <>
      {fetching && (
        <>
          <span
            role="status"
            className="max-w-48 truncate font-mono text-mono-sm text-on-surface-variant"
          >
            {progress}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t.titleBar.cancel}
            title={t.titleBar.cancel}
            onClick={() => useApp.getState().cancelFetch()}
          >
            <X className="size-4" aria-hidden />
          </Button>
        </>
      )}
      <Button
        title={t.titleBar.fetchHint}
        className="border-primary/50"
        disabled={fetching}
        onClick={() => void fetchWithFeedback()}
      >
        <RefreshCw
          className={cn("size-4 text-primary", fetching && "motion-safe:animate-spin")}
          aria-hidden
        />
        <span>{fetching ? t.titleBar.fetching : t.titleBar.fetch(remote)}</span>
        {(ahead > 0 || behind > 0) && (
          <span className="rounded-sm bg-surface-lowest px-1.5 font-mono text-mono-sm text-primary tabular-nums">
            {ahead > 0 && <span title={t.titleBar.ahead(ahead)}>↑{ahead}</span>}
            {behind > 0 && <span title={t.titleBar.behind(behind)}> ↓{behind}</span>}
          </span>
        )}
      </Button>
    </>
  );
}

function WindowControls({ system }: { system: System }) {
  const controls = [
    { label: t.titleBar.minimize, icon: Minus, run: system.window.minimize },
    { label: t.titleBar.maximize, icon: Square, run: system.window.toggleMaximize },
    { label: t.titleBar.close, icon: X, run: system.window.close },
  ];
  return (
    <div className="ms-1 flex items-center gap-0.5 border-s border-outline-variant ps-2">
      {controls.map(({ label, icon: Icon, run }, index) => (
        <Button
          key={label}
          variant="ghost"
          size="icon"
          aria-label={label}
          className={cn(
            "w-8",
            index === 2 && "hover:bg-git-deleted hover:text-on-git-deleted",
          )}
          onClick={() => void run()}
        >
          <Icon className={index === 1 ? "size-3.5" : "size-4"} aria-hidden />
        </Button>
      ))}
    </div>
  );
}

export function TitleBar({
  system,
  onOpenPalette,
}: {
  system: System;
  onOpenPalette: () => void;
}) {
  const overlayTrafficLights = system.isDesktop && system.isMac;
  return (
    <header
      {...drag}
      className={cn(
        "island flex h-12 shrink-0 items-center gap-2 px-3",
        // Room for the native macOS buttons drawn over the window.
        overlayTrafficLights && "ps-20",
      )}
    >
      <div
        {...drag}
        className="flex shrink-0 items-center gap-2 border-e border-outline-variant pe-3"
      >
        <span className="pointer-events-none flex items-center gap-2">
          <Logo />
          <span className="text-title-md">{t.appName}</span>
        </span>
      </div>
      <RepositorySwitcher canOpen={system.isDesktop} />
      <BranchSwitcher />
      <div {...drag} className="h-full min-w-4 flex-1" />
      <SyncButton />
      <Button
        className="bg-surface-lowest text-on-surface-variant"
        aria-keyshortcuts={system.isMac ? "Meta+K" : "Control+K"}
        onClick={onOpenPalette}
      >
        <Search className="size-4" aria-hidden />
        <span className="hidden text-body-sm xl:inline">{t.titleBar.quickActions}</span>
        <span className="sr-only xl:hidden">{t.titleBar.quickActions}</span>
        <kbd className="rounded-sm bg-surface-high px-1.5 font-mono text-mono-sm">
          {system.isMac ? "⌘K" : "Ctrl+K"}
        </kbd>
      </Button>
      {system.isDesktop && !system.isMac && <WindowControls system={system} />}
    </header>
  );
}
