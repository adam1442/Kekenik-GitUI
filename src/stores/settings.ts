import { create } from "zustand";
import type { PullMode } from "@/git/sync";
import type { Storage } from "@/platform/types";
import { toPlatformError, useApp } from "./app";

export type ThemePreference = "dark" | "light" | "system";
export type Density = "comfortable" | "compact";

/** An unfinished commit message. */
export interface Draft {
  summary: string;
  description: string;
  /** One `Name <email>` per line. */
  coauthors: string;
}

export interface Settings {
  theme: ThemePreference;
  density: Density;
  sidebarWidth: number;
  /** Only the icons of the side menu are shown. */
  sidebarCollapsed: boolean;
  /** A `#rrggbb` colour replacing the theme's blue; "" keeps the theme's. */
  accent: string;
  diffSplit: boolean;
  pullMode: PullMode;
  /** The next-step card and beginner tips. */
  guides: boolean;
  /** Ids of the quick actions used last, newest first. */
  recentActions: string[];
  /** Widths of the history columns; a graph width of 0 is automatic. */
  historyRefsWidth: number;
  historyGraphWidth: number;
  /** Unfinished commit messages by project path, newest last. */
  drafts: Record<string, Draft>;
}

export const MAX_DRAFTS = 30;

export const SIDEBAR = { default: 220, min: 180, max: 360 } as const;
export const REFS_COLUMN = { default: 200, min: 90, max: 480 } as const;
export const GRAPH_COLUMN = { min: 60, max: 900 } as const;
export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  density: "comfortable",
  sidebarWidth: SIDEBAR.default,
  sidebarCollapsed: false,
  accent: "",
  diffSplit: false,
  pullMode: "ff-only",
  guides: true,
  recentActions: [],
  drafts: {},
  historyRefsWidth: REFS_COLUMN.default,
  historyGraphWidth: 0,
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

const isColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** Tolerates missing, old or damaged files: bad values fall back to defaults. */
export function parseSettings(text: string | null): Settings {
  let raw: Partial<Settings> = {};
  try {
    raw = migrate(Object(JSON.parse(text ?? "{}")));
  } catch {
    // A damaged file must never stop the app from starting.
  }
  const width = Number(raw.sidebarWidth);
  const text_ = (value: unknown) => (typeof value === "string" ? value : "");
  const drafts = Object.entries(Object(raw.drafts) as Record<string, unknown>)
    .slice(-MAX_DRAFTS)
    .map(([path, value]) => {
      const draft = Object(value) as Partial<Draft>;
      return [
        path,
        {
          summary: text_(draft.summary),
          description: text_(draft.description),
          coauthors: text_(draft.coauthors),
        },
      ] as const;
    });
  const refsWidth = Number(raw.historyRefsWidth) || REFS_COLUMN.default;
  const graphWidth = Number(raw.historyGraphWidth) || 0;
  return {
    historyRefsWidth: Math.min(REFS_COLUMN.max, Math.max(REFS_COLUMN.min, refsWidth)),
    historyGraphWidth:
      graphWidth > 0
        ? Math.min(GRAPH_COLUMN.max, Math.max(GRAPH_COLUMN.min, graphWidth))
        : 0,
    diffSplit: raw.diffSplit === true,
    sidebarCollapsed: raw.sidebarCollapsed === true,
    accent: isColor(raw.accent) ? raw.accent : "",
    density: raw.density === "compact" ? "compact" : "comfortable",
    pullMode:
      raw.pullMode === "merge" || raw.pullMode === "rebase" ? raw.pullMode : "ff-only",
    drafts: Object.fromEntries(drafts),
    guides: raw.guides !== false,
    recentActions: Array.isArray(raw.recentActions)
      ? raw.recentActions.filter((id) => typeof id === "string").slice(0, 5)
      : [],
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
    const { storage, theme, sidebarWidth, diffSplit, pullMode, drafts } = get();
    const { historyRefsWidth, historyGraphWidth, guides, recentActions } = get();
    const { density, sidebarCollapsed, accent } = get();
    const contents = JSON.stringify({
      version: SETTINGS_VERSION,
      theme,
      density,
      sidebarWidth,
      sidebarCollapsed,
      accent,
      diffSplit,
      pullMode,
      drafts,
      historyRefsWidth,
      historyGraphWidth,
      guides,
      recentActions,
    });
    pendingSave = pendingSave
      .then(() => storage?.save(contents))
      .catch((error) => useApp.setState({ error: toPlatformError(error) }));
    await pendingSave;
  },
}));
