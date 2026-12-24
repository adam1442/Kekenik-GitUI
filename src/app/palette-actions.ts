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
  type LucideIcon,
} from "lucide-react";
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
import { useApp, VIEWS } from "@/stores/app";
import { useChanges } from "@/stores/changes";
import { useSettings } from "@/stores/settings";
import { syncState } from "./sync-state";

export interface PaletteAction {
  id: string;
  group: keyof typeof t.palette.groups;
  label: string;
  hint: string;
  icon: LucideIcon;
  run: () => void;
}

/** Only actions that work right now are listed. */
export function usePaletteActions(): PaletteAction[] {
  const repository = useApp((s) => s.repository);
  const isDesktop = useApp((s) => s.platform?.system.isDesktop ?? false);
  const actions: PaletteAction[] = [];
  const view = useApp((s) => s.view);
  const rows = useHistory((s) => s.layout?.rows);
  const selected = useHistory((s) => s.selected);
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
    ) => actions.push({ id, group: "project", label, hint, icon, run });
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
          add("stash-all", t.palette.stashAll, Archive, () => void saveForLater());
        }
        if (changes.every((c) => c.kind !== "conflicted" && !c.submodule)) {
          add("discard-all", t.palette.discardAll, Trash2, () =>
            useChanges.getState().show({ kind: "discard", changes }),
          );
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
        group: "project",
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
  return actions;
}
