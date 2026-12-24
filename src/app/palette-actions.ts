import {
  CloudUpload,
  Download,
  FolderOpen,
  FolderPlus,
  Monitor,
  Moon,
  RefreshCw,
  RotateCw,
  Search,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { VIEW_ICONS } from "@/components/Sidebar";
import { defaultRemote } from "@/git/workflows";
import { t } from "@/i18n/en";
import { useApp, VIEWS } from "@/stores/app";
import { useSettings } from "@/stores/settings";
import { fetchWithFeedback } from "./actions";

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
    const remote = defaultRemote(repository);
    if (remote) {
      actions.push({
        id: "fetch",
        group: "project",
        label: t.titleBar.fetch(remote),
        hint: t.titleBar.fetchHint,
        icon: RefreshCw,
        run: () => void fetchWithFeedback(),
      });
    }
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
