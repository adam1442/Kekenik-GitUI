import { create } from "zustand";
import type { Storage } from "@/platform/types";
import { toPlatformError, useApp } from "./app";

export type ThemePreference = "dark" | "light" | "system";

export interface Settings {
  theme: ThemePreference;
  sidebarWidth: number;
}

export const SIDEBAR = { default: 220, min: 180, max: 360 } as const;
export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  sidebarWidth: SIDEBAR.default,
};

/** Tolerates missing, old or damaged files: bad values fall back to defaults. */
export function parseSettings(text: string | null): Settings {
  let raw: Partial<Settings> = {};
  try {
    raw = Object(JSON.parse(text ?? "{}"));
  } catch {
    // A damaged file must never stop the app from starting.
  }
  const width = Number(raw.sidebarWidth);
  return {
    theme:
      raw.theme === "dark" || raw.theme === "light" || raw.theme === "system"
        ? raw.theme
        : DEFAULT_SETTINGS.theme,
    sidebarWidth: Number.isFinite(width)
      ? Math.min(SIDEBAR.max, Math.max(SIDEBAR.min, Math.round(width)))
      : DEFAULT_SETTINGS.sidebarWidth,
  };
}

interface SettingsState extends Settings {
  storage: Storage | null;
  load(storage: Storage): Promise<void>;
  update(patch: Partial<Settings>): Promise<void>;
}

/** Saves run one at a time so an older write can never replace a newer one. */
let pendingSave: Promise<unknown> = Promise.resolve();

export const useSettings = create<SettingsState>()((set, get) => ({
  ...DEFAULT_SETTINGS,
  storage: null,
  async load(storage) {
    const settings = parseSettings(await storage.load());
    set({ ...settings, storage });
  },
  async update(patch) {
    set(patch);
    const { storage, theme, sidebarWidth } = get();
    const contents = JSON.stringify({ theme, sidebarWidth }, null, 2);
    pendingSave = pendingSave
      .then(() => storage?.save(contents))
      .catch((error) => useApp.setState({ error: toPlatformError(error) }));
    await pendingSave;
  },
}));
