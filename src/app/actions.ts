import {
  Archive,
  ArrowDownToLine,
  ArrowUpFromLine,
  CircleCheck,
  CloudUpload,
  Download,
  FolderOpen,
  FolderPlus,
  GitBranch,
  ListChecks,
  ListX,
  Monitor,
  Moon,
  RefreshCw,
  RotateCw,
  Search,
  Sun,
  Tag,
  Trash2,
  Boxes,
  Cherry,
  EyeOff,
  FileSearch,
  GitCompare,
  GitPullRequest,
  HardDrive,
  History,
  Keyboard,
  ListOrdered,
  RotateCcw,
  Server,
  Terminal,
  type LucideIcon,
} from "lucide-react";
import { create } from "zustand";
import { VIEW_ICONS } from "@/components/Sidebar";
import { commitMenu, inCurrentBranch } from "@/features/history/menu";
import { useHistory } from "@/stores/history";
import { useBranchesView } from "@/features/branches/Branches";
import { saveForLater, stageFiles, unstageFiles } from "@/features/changes/operations";
import {
  fetchUpdates,
  pullChanges,
  pushChanges,
  syncBoth,
} from "@/features/sync/operations";
import { t } from "@/i18n/en";
import { toPlatformError, useApp, VIEWS } from "@/stores/app";
import { openTool, TOOLS, type ToolId } from "@/stores/tools";
import { useChanges } from "@/stores/changes";
import { useSettings } from "@/stores/settings";
import { syncState } from "./sync-state";

export interface AppAction {
  id: string;
  group: keyof typeof t.palette.groups;
  label: string;
  hint: string;
  icon: LucideIcon;
  /** `Mod` is Ctrl, or Command on a Mac. */
  shortcut?: string;
  destructive?: boolean;
  run: () => void;
}

const SHORTCUTS: Record<string, string> = {
  push: "Mod+P",
  pull: "Mod+Shift+P",
  "new-branch": "Mod+B",
  "stash-all": "Mod+S",
  "view-changes": "Mod+1",
  "view-history": "Mod+2",
  "view-branches": "Mod+3",
  "view-stashes": "Mod+4",
  "view-tools": "Mod+5",
  "view-settings": "Mod+,",
  terminal: "Mod+`",
  shortcuts: "F1",
};

export const useShortcutsHelp = create<{ open: boolean }>()(() => ({ open: false }));

/** Subscribes to everything that decides which actions are available. */
export function useActions(): AppAction[] {
  useApp((s) => s.repository);
  useApp((s) => s.platform);
  useApp((s) => s.view);
  useHistory((s) => s.layout);
  useHistory((s) => s.selected);
  return listActions();
}

/**
 * The one registry of actions, used by the palette, the keyboard and the
 * Advanced screen. Only actions that work right now are listed.
 */
export function listActions(): AppAction[] {
  const { repository, platform, view } = useApp.getState();
  const isDesktop = platform?.system.isDesktop ?? false;
  const actions: AppAction[] = [];
  const rows = useHistory.getState().layout?.rows;
  const selected = useHistory.getState().selected;
  // Advanced actions on the commit selected in History.
  const commit = rows?.find((r) => r.commit.oid === selected)?.commit;
  if (view === "history" && repository && commit?.authorDate) {
    const contained = inCurrentBranch(rows!, repository.head, commit.oid);
    for (const item of commitMenu(commit, contained)) {
      actions.push({
        id: `commit-${item.id}`,
        group: "commit",
        label: item.label,
        hint: `${item.hint} (${commit.oid.slice(0, 7)})`,
        icon: item.icon,
        run: item.run,
      });
    }
  }
  if (isDesktop) {
    actions.push({
      id: "open",
      group: "project",
      label: t.titleBar.openFolder,
      hint: t.titleBar.openFolderHint,
      icon: FolderOpen,
      run: () => void useApp.getState().pickRepository(),
    });
    actions.push(
      {
        id: "switch",
        group: "project",
        label: t.titleBar.switch,
        hint: t.titleBar.switchHint,
        icon: Search,
        run: () => useApp.getState().showDialog({ kind: "switcher" }),
      },
      {
        id: "clone",
        group: "project",
        label: t.titleBar.clone,
        hint: t.titleBar.cloneHint,
        icon: Download,
        run: () => useApp.getState().showScreen("clone"),
      },
      {
        id: "create",
        group: "project",
        label: t.titleBar.create,
        hint: t.titleBar.createHint,
        icon: FolderPlus,
        run: () => useApp.getState().showDialog({ kind: "create" }),
      },
    );
    if (repository && repository.remotes.length === 0) {
      actions.push({
        id: "publish",
        group: "project",
        label: t.publish.action,
        hint: t.publish.hint,
        icon: CloudUpload,
        run: () => useApp.getState().showDialog({ kind: "publish" }),
      });
    }
  }
  if (repository) {
    actions.push({
      id: "refresh",
      group: "project",
      label: t.changes.refresh,
      hint: t.changes.refreshHint,
      icon: RotateCw,
      run: () => void useApp.getState().refresh(),
    });
    const { remote } = syncState(repository);
    const add = (
      id: string,
      { label, hint }: { label: string; hint: string },
      icon: LucideIcon,
      run: () => void,
    ) => actions.push({ id, group: "sync", label, hint, icon, run });
    if (remote) {
      add(
        "fetch",
        { label: t.titleBar.fetch(remote), hint: t.titleBar.fetchHint },
        RefreshCw,
        () => void fetchUpdates(),
      );
    }
    if (isDesktop) {
      if (repository.upstream) {
        const { hints } = t.sync;
        const name = remote ?? "";
        add(
          "pull",
          { label: t.sync.pull(name), hint: hints.pull },
          ArrowDownToLine,
          () => void pullChanges(),
        );
        add(
          "push",
          { label: t.sync.push(name), hint: hints.push },
          ArrowUpFromLine,
          () => void pushChanges(),
        );
        add(
          "sync",
          { label: t.sync.sync(name), hint: hints.sync },
          RefreshCw,
          () => void syncBoth(),
        );
      }
      const { changes } = repository;
      if (changes.length > 0) {
        const show = (target: "commit" | "files") => {
          useApp.getState().showScreen("main");
          useApp.getState().setView("changes");
          useChanges.getState().focusOn(target);
        };
        add("commit", t.palette.commit, CircleCheck, () => show("commit"));
        add("stage-all", t.palette.stageAll, ListChecks, () => void stageFiles(changes));
        add("unstage-all", t.palette.unstageAll, ListX, () => void unstageFiles(changes));
        if (repository.head !== null) {
          actions.push({
            id: "stash-all",
            group: "branches",
            ...t.palette.stashAll,
            icon: Archive,
            run: () => void saveForLater(),
          });
        }
        if (changes.every((c) => c.kind !== "conflicted" && !c.submodule)) {
          actions.push({
            id: "discard-all",
            group: "caution",
            ...t.palette.discardAll,
            icon: Trash2,
            destructive: true,
            run: () => useChanges.getState().show({ kind: "discard", changes }),
          });
        }
      }
    }
  }
  if (repository?.head) {
    const branches = (
      id: string,
      label: string,
      hint: string,
      tab: "branches" | "tags",
    ) =>
      actions.push({
        id,
        group: "branches",
        label,
        hint,
        icon: tab === "tags" ? Tag : GitBranch,
        run: () => {
          useApp.getState().showScreen("main");
          useApp.getState().setView("branches");
          useBranchesView.setState({ tab });
        },
      });
    const words = t.palette;
    branches("new-branch", words.newBranch.label, words.newBranch.hint, "branches");
    branches("merge", words.merge.label, words.merge.hint, "branches");
    branches("tags", words.tags.label, words.tags.hint, "tags");
  }
  for (const view of VIEWS) {
    actions.push({
      id: `view-${view}`,
      group: "view",
      label: t.palette.goTo(t.views[view].label),
      hint: t.views[view].hint,
      icon: VIEW_ICONS[view],
      run: () => {
        useApp.getState().showScreen("main");
        useApp.getState().setView(view);
      },
    });
  }
  const icons = { dark: Moon, light: Sun, system: Monitor };
  for (const theme of ["dark", "light", "system"] as const) {
    actions.push({
      id: `theme-${theme}`,
      group: "appearance",
      label: t.palette.useTheme(t.settings.themes[theme]),
      hint: t.palette.themeHint,
      icon: icons[theme],
      run: () => void useSettings.getState().update({ theme }),
    });
  }
  if (repository) {
    for (const id of TOOLS) {
      if (!repository.head && !["remotes", "ignore", "lfs"].includes(id)) continue;
      actions.push({
        id: `tool-${id}`,
        group: "advanced",
        ...t.tools.cards[id],
        icon: TOOL_ICONS[id],
        destructive: id === "reset",
        run: () => openTool(id),
      });
    }
    if (isDesktop) {
      actions.push({
        id: "terminal",
        group: "advanced",
        ...t.palette.terminal,
        icon: Terminal,
        run: () =>
          void platform!.system
            .openTerminal(repository.path)
            .catch((error) => useApp.setState({ error: toPlatformError(error) })),
      });
    }
  }
  actions.push({
    id: "shortcuts",
    group: "view",
    ...t.palette.shortcuts,
    icon: Keyboard,
    run: () => useShortcutsHelp.setState({ open: true }),
  });
  return actions.map((action) => ({ ...action, shortcut: SHORTCUTS[action.id] }));
}

export const TOOL_ICONS: Record<ToolId, LucideIcon> = {
  rebase: ListOrdered,
  reset: RotateCcw,
  "cherry-pick": Cherry,
  "time-machine": History,
  file: FileSearch,
  compare: GitCompare,
  remotes: Server,
  ignore: EyeOff,
  submodules: Boxes,
  lfs: HardDrive,
  "pull-request": GitPullRequest,
};

/** Runs an action and remembers it for the "Recently used" group. */
export function runAction(action: AppAction) {
  // Actions on a selected commit depend on the selection, so are not recalled.
  if (!action.id.startsWith("commit-")) {
    const { recentActions, update } = useSettings.getState();
    const next = [action.id, ...recentActions.filter((id) => id !== action.id)];
    void update({ recentActions: next.slice(0, 5) });
  }
  action.run();
}

const KEYS: Record<string, string> = { ",": "Comma", "`": "Backquote" };

/** Matches physical keys, so shortcuts work on every keyboard layout. */
export function matchesShortcut(
  shortcut: string,
  event: Pick<KeyboardEvent, "code" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">,
  isMac: boolean,
) {
  const parts = shortcut.split("+");
  const key = parts.pop()!;
  const code =
    KEYS[key] ??
    (/^[A-Z]$/.test(key) ? `Key${key}` : /^\d$/.test(key) ? `Digit${key}` : key);
  return (
    event.code === code &&
    !event.altKey &&
    (isMac ? event.metaKey : event.ctrlKey) === parts.includes("Mod") &&
    event.shiftKey === parts.includes("Shift")
  );
}
