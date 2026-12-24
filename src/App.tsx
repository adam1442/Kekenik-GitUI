import { useEffect, useState } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { Toaster } from "sonner";
import { applyTheme } from "@/app/theme";
import { CommandPalette } from "@/components/CommandPalette";
import { ErrorNotice } from "@/components/ErrorNotice";
import { NextStepCard } from "@/components/NextStepCard";
import { Sidebar } from "@/components/Sidebar";
import { TitleBar } from "@/components/TitleBar";
import { Workspace } from "@/features/Workspace";
import { t } from "@/i18n/en";
import type { Platform } from "@/platform/types";
import { toPlatformError, useApp } from "@/stores/app";
import { SIDEBAR, useSettings } from "@/stores/settings";

/** Called once a resize is finished, not on every pointer move. */
function saveSidebarWidth() {
  const width = document.getElementById("sidebar")?.offsetWidth ?? 0;
  const { sidebarWidth, update } = useSettings.getState();
  if (width >= SIDEBAR.min && Math.abs(width - sidebarWidth) > 1) {
    void update({ sidebarWidth: width });
  }
}

export function App({ platform }: { platform: Platform }) {
  const theme = useSettings((s) => s.theme);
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
      setReady(true);
    })();
  }, [platform]);

  useEffect(() => applyTheme(theme), [theme]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const modifier = platform.system.isMac ? event.metaKey : event.ctrlKey;
      // Physical key, so it also works on Persian and other layouts.
      if (modifier && event.code === "KeyK") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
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

  // Wait for saved settings so the sidebar gets its stored width.
  if (!ready) return null;

  return (
    <div className="flex h-full flex-col gap-2 p-2">
      <TitleBar system={platform.system} onOpenPalette={() => setPaletteOpen(true)} />
      <Group
        orientation="horizontal"
        className="min-h-0 flex-1"
        onLayoutChanged={saveSidebarWidth}
      >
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
        <Panel id="workspace">
          <main className="flex h-full min-w-0 flex-col gap-2">
            <ErrorNotice />
            <NextStepCard />
            <div className="min-h-0 flex-1">
              <Workspace />
            </div>
          </main>
        </Panel>
      </Group>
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
