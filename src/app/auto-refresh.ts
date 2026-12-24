import { useEffect } from "react";
import type { Platform } from "@/platform/types";
import { useApp } from "@/stores/app";

export const WATCH_DELAY = 500;

/**
 * Calls `refresh` once per burst of events. The delay is not restarted by later
 * events, so a program that never stops writing cannot postpone it for ever,
 * and two refreshes never overlap.
 */
export function debouncedRefresh(refresh: () => Promise<unknown>, delay = WATCH_DELAY) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let again = false;
  const trigger = () => {
    if (running) again = true;
    else {
      timer ??= setTimeout(() => {
        running = true;
        void refresh().finally(() => {
          running = false;
          timer = undefined;
          if (again) {
            again = false;
            trigger();
          }
        });
      }, delay);
    }
  };
  return {
    trigger,
    stop() {
      clearTimeout(timer);
      again = false;
      timer = undefined;
    },
  };
}

/** Reads the project again when its files change. */
export function useAutoRefresh(platform: Platform) {
  const path = useApp((s) => s.repository?.path);
  useEffect(() => {
    if (!path) return;
    let current = true;
    const refresh = debouncedRefresh(() => useApp.getState().refresh());
    // Without a watcher, window focus and the Refresh button still work.
    platform.system.watch(path, () => current && refresh.trigger()).catch(() => {});
    return () => {
      current = false;
      refresh.stop();
    };
  }, [platform, path]);
}
