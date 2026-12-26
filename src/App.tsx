import { useEffect, useState } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { toast, Toaster } from "sonner";
import { useAutoRefresh } from "@/app/auto-refresh";
import { useRoundedWindow } from "@/app/rounded-window";
import { applyTheme } from "@/app/theme";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CommandPalette } from "@/components/CommandPalette";
import { ErrorNotice } from "@/components/ErrorNotice";
import { NextStepCard } from "@/components/NextStepCard";
import { ProtectionBanner } from "@/components/ProtectionBanner";
import { Sidebar } from "@/components/Sidebar";
import { TitleBar } from "@/components/TitleBar";
import { ChangesDialogs } from "@/features/changes/ChangesDialogs";
import { GitMissing } from "@/features/GitMissing";
import { CloneScreen } from "@/features/onboarding/CloneScreen";
import { Dialogs } from "@/features/onboarding/Dialogs";
import { Workspace } from "@/features/Workspace";
import { t } from "@/i18n/en";
import type { Platform } from "@/platform/types";
import { toPlatformError, useApp } from "@/stores/app";
import { listActions, matchesShortcut, runAction } from "@/app/actions";
import { ShortcutsHelp } from "@/components/ShortcutsHelp";
import { useGitHub } from "@/stores/github";
import { SIDEBAR, useSettings } from "@/stores/settings";
import { useRepoState } from "@/stores/repo-state";

/** Called once a resize is finished, not on every pointer move. */
function saveSidebarWidth() {
  const width = document.getElementById("sidebar")?.offsetWidth ?? 0;
  const { sidebarWidth, update } = useSettings.getState();
  if (width >= SIDEBAR.min && Math.abs(width - sidebarWidth) > 1) {
    void update({ sidebarWidth: width });
  }
}

export function App({ platform }: { platform: Platform }) {
  const screen = useApp((s) => s.screen);
  const theme = useSettings((s) => s.theme);
  const density = useSettings((s) => s.density);
  const accent = useSettings((s) => s.accent);
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const info = useApp((s) => s.info);
  const [ready, setReady] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    void (async () => {
      let failure: unknown;
      try {
        await useSettings.getState().load(platform.storage);
      } catch (error) {
        failure = error;
      }
      await useApp.getState().init(platform);
      if (failure) useApp.setState({ error: toPlatformError(failure) });
      if (useSettings.getState().recovered) {
        toast.warning(t.settings.recovered, { id: "recovered", duration: 10_000 });
      }
      setReady(true);
    })();
  }, [platform]);

  useEffect(() => applyTheme(theme, accent), [theme, accent]);
  useRoundedWindow(platform);
  useEffect(() => {
    document.documentElement.dataset.density = density;
  }, [density]);
  useAutoRefresh(platform);
  const repository = useApp((s) => s.repository);
  // Every new snapshot may start or end a merge, or change the saved work.
  useEffect(() => {
    if (!repository) return;
    const repo = { git: platform.git, files: platform.files, path: repository.path };
    void useRepoState.getState().sync(repo, repository);
  }, [platform, repository]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const modifier = platform.system.isMac ? event.metaKey : event.ctrlKey;
      // Physical key, so it also works on Persian and other layouts.
      if (modifier && event.code === "KeyK") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      // Typing must never start a Git action (Ctrl+S is a habit from editors).
      const typing = (event.target as Element | null)?.closest?.(
        "input:not([type=checkbox]):not([type=radio]), textarea, select",
      );
      if (typing) return;
      // Dialogs handle their own keys.
      if (event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      const action = listActions().find(
        (a) => a.shortcut && matchesShortcut(a.shortcut, event, platform.system.isMac),
      );
      if (action) {
        event.preventDefault();
        if (!event.repeat) runAction(action);
      }
    };
    // Coming back from the editor should show the latest edits.
    const onFocus = () => void useApp.getState().refresh();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("focus", onFocus);
    };
  }, [platform]);

  useEffect(() => {
    void useGitHub.getState().readStatus(platform);
    platform.system.onFolderDrop((folder) => {
      if (folder) void useApp.getState().openFolder(folder);
      else toast(t.drop.notFolder);
    });
  }, [platform]);

  // Wait for saved settings so the sidebar gets its stored width.
  if (!ready) return null;

  const gitMissing = platform.system.isDesktop && info !== null && !info.git.usable;

  return (
    <div className="flex h-full flex-col gap-2 p-2">
      <TitleBar system={platform.system} onOpenPalette={() => setPaletteOpen(true)} />
      {gitMissing ? (
        <GitMissing git={info.git} system={platform.system} />
      ) : screen === "clone" ? (
        <>
          <ErrorNotice />
          <CloneScreen platform={platform} />
        </>
      ) : (
        <div className="flex min-h-0 flex-1">
          {collapsed && (
            <div className="me-2 w-14 shrink-0">
              <Sidebar />
            </div>
          )}
          <Group
            orientation="horizontal"
            className="min-h-0 min-w-0 flex-1"
            onLayoutChanged={saveSidebarWidth}
          >
            {!collapsed && (
              <>
                <Panel
                  id="sidebar"
                  defaultSize={useSettings.getState().sidebarWidth}
                  minSize={SIDEBAR.min}
                  maxSize={SIDEBAR.max}
                  groupResizeBehavior="preserve-pixel-size"
                >
                  <Sidebar />
                </Panel>
                <Separator
                  aria-label={t.sidebar.resize}
                  className="w-2 rounded-full transition-colors hover:bg-primary/40"
                />
              </>
            )}
            <Panel id="workspace">
              <main className="flex h-full min-w-0 flex-col gap-2">
                <ErrorNotice />
                <ProtectionBanner />
                <NextStepCard />
                <div className="min-h-0 flex-1">
                  <Workspace />
                </div>
              </main>
            </Panel>
          </Group>
        </div>
      )}
      <Dialogs platform={platform} />
      <ChangesDialogs />
      <ConfirmDialog />
      <ShortcutsHelp isMac={platform.system.isMac} />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <Toaster
        theme={theme}
        position="bottom-right"
        toastOptions={{
          style: {
            background: "var(--surface-high)",
            color: "var(--on-surface)",
            border: "1px solid var(--outline-variant)",
          },
        }}
      />
    </div>
  );
}
