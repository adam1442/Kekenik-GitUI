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

export const SETTINGS_VERSION = 1;

type Document = Record<string, unknown>;

/** `MIGRATIONS[n]` upgrades a version `n` document to `n + 1`. */
const MIGRATIONS: ((old: Document) => Document)[] = [
  // Version 0 had the same fields and no version number.
  (old) => old,
];

export function migrate(document: Document): Document {
  let version = Number(document.version) || 0;
  let next = document;
  while (version >= 0 && version < MIGRATIONS.length) {
    next = MIGRATIONS[version](next);
    version += 1;
  }
  return { ...next, version };
}

/** Tolerates missing, old or damaged files: bad values fall back to defaults. */
export function parseSettings(text: string | null): Settings {
  let raw: Partial<Settings> = {};
  try {
    raw = migrate(Object(JSON.parse(text ?? "{}")));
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
  /** The saved file was damaged and has been restored or reset. */
  recovered: boolean;
  load(storage: Storage): Promise<void>;
  update(patch: Partial<Settings>): Promise<void>;
}

/** Saves run one at a time so an older write can never replace a newer one. */
let pendingSave: Promise<unknown> = Promise.resolve();

export const useSettings = create<SettingsState>()((set, get) => ({
  ...DEFAULT_SETTINGS,
  storage: null,
  recovered: false,
  async load(storage) {
    const { contents, recovered } = await storage.load();
    set({ ...parseSettings(contents), storage, recovered });
  },
  async update(patch) {
    set(patch);
    const { storage, theme, sidebarWidth } = get();
    const contents = JSON.stringify({ version: SETTINGS_VERSION, theme, sidebarWidth });
    pendingSave = pendingSave
      .then(() => storage?.save(contents))
      .catch((error) => useApp.setState({ error: toPlatformError(error) }));
    await pendingSave;
  },
}));
