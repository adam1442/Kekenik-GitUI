import { cancelSync, fetchUpdates } from "@/features/sync/operations";
import { useChanges } from "@/stores/changes";
// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RepositorySnapshot } from "@/git/types";
import { createMemoryPlatform } from "@/platform/memory";
import type { GitRunner } from "@/platform/types";
import { useApp } from "@/stores/app";
import { DEFAULT_SETTINGS, migrate, parseSettings, useSettings } from "@/stores/settings";
import { nextStep } from "./next-step";
import { applyTheme, resolveTheme } from "./theme";

const snapshot: RepositorySnapshot = {
  path: "/p",
  name: "p",
  branch: "main",
  upstream: null,
  ahead: 0,
  behind: 0,
  changes: [],
  branches: ["main"],
  remotes: [],
};

describe("theme", () => {
  it("follows the OS only for Match OS", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
  });

  it("applies and keeps following the OS preference", () => {
    let listener = () => {};
    const query = {
      matches: false,
      addEventListener: (_: string, next: () => void) => (listener = next),
      removeEventListener: vi.fn(),
    };
    window.matchMedia = vi.fn().mockReturnValue(query);
    const stop = applyTheme("system");
    expect(document.documentElement.dataset.theme).toBe("light");
    query.matches = true;
    listener();
    expect(document.documentElement.dataset.theme).toBe("dark");
    stop();
    expect(query.removeEventListener).toHaveBeenCalled();
  });
});

describe("settings", () => {
  it("survives damaged files and clamps the sidebar", () => {
    expect(parseSettings("{oops")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("null")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"density":"compact"}').density).toBe("compact");
    expect(parseSettings('{"theme":"pink","sidebarWidth":9999}')).toEqual({
      ...DEFAULT_SETTINGS,
      theme: "system",
      sidebarWidth: 360,
    });
  });

  it("upgrades documents without a version", () => {
    expect(migrate({ theme: "dark" })).toEqual({ theme: "dark", version: 1 });
    expect(migrate({ version: 9 })).toEqual({ version: 9 });
  });

  it("persists through the platform storage only", async () => {
    const { storage } = createMemoryPlatform();
    await useSettings.getState().load(storage);
    await Promise.all([
      useSettings.getState().update({ theme: "light" }),
      useSettings.getState().update({ sidebarWidth: 240 }),
    ]);
    expect(parseSettings((await storage.load()).contents)).toEqual({
      ...DEFAULT_SETTINGS,
      theme: "light",
      sidebarWidth: 240,
    });
  });
});

describe("next step", () => {
  const step = (patch: Partial<RepositorySnapshot> | null, canOpen = true) =>
    nextStep({
      gitMissing: false,
      canOpen,
      repository: patch && { ...snapshot, ...patch },
    })?.id ?? null;

  it("suggests the most urgent thing first", () => {
    expect(step(null)).toBe("open");
    expect(step(null, false)).toBeNull();
    expect(step({ changes: [{ path: "a", kind: "conflicted" }], behind: 1 })).toBe(
      "conflicts",
    );
    expect(step({ changes: [{ path: "a", kind: "modified" }] })).toBe("changes");
    expect(step({ changes: [{ path: "a", kind: "modified", staged: "modified" }] })).toBe(
      "commit",
    );
    const published = { remotes: ["origin"], upstream: "origin/main" };
    expect(step({ ...published, behind: 2, ahead: 1 })).toBe("diverged");
    expect(step({ ...published, behind: 2 })).toBe("behind");
    expect(step({ ...published, ahead: 1 })).toBe("ahead");
    expect(step({ remotes: ["origin"], upstream: null })).toBe("publish-branch");
    expect(step(published)).toBe("clean");
    expect(step({})).toBe("idle");
  });
});

describe("app store", () => {
  beforeEach(() => useApp.setState(useApp.getInitialState()));

  it("shows a failure and keeps no half-open project", async () => {
    await useApp.getState().init(createMemoryPlatform({ pick: "/work/demo" }));
    await useApp.getState().pickRepository();
    expect(useApp.getState().error?.code).toBe("git-not-found");
    expect(useApp.getState().repository).toBeNull();
    expect(useApp.getState().busy).toBe(false);
  });

  it("opens a picked project", async () => {
    const git = {
      run: async (_: string, args: readonly string[]) => ({
        code: 0,
        stderr: "",
        stdout: args[0] === "status" ? "# branch.head main\0? a.txt\0" : "",
      }),
    };
    await useApp.getState().init(createMemoryPlatform({ git, pick: "/work/demo" }));
    await useApp.getState().pickRepository();
    expect(useApp.getState().repository).toMatchObject({
      name: "demo",
      branch: "main",
      changes: [{ path: "a.txt", kind: "untracked" }],
    });
    expect(useApp.getState().recent).toEqual(["/work/demo"]);
  });

  it("reopens the last project and ignores one that moved", async () => {
    const git = {
      run: async () => ({ code: 0, stderr: "", stdout: "" }),
    };
    await useApp.getState().init(createMemoryPlatform({ git, recent: ["/work/last"] }));
    await vi.waitFor(() => expect(useApp.getState().repository?.name).toBe("last"));

    useApp.setState(useApp.getInitialState());
    await useApp.getState().init(createMemoryPlatform({ recent: ["/gone"] }));
    await vi.waitFor(() => expect(useApp.getState().busy).toBe(false));
    expect(useApp.getState().error).toBeNull();
    expect(useApp.getState().repository).toBeNull();
  });

  it("stops a fetch without reporting an error", async () => {
    let started = false;
    const git: GitRunner = {
      run: (_, args, options) =>
        args[0] === "fetch"
          ? new Promise((_resolve, reject) => {
              started = true;
              options?.signal?.addEventListener("abort", () =>
                reject({ code: "cancelled", detail: "" }),
              );
            })
          : Promise.resolve({
              code: 0,
              stderr: "",
              stdout: args[0] === "remote" ? "origin\n" : "",
            }),
    };
    await useApp.getState().init(createMemoryPlatform({ git, pick: "/work/demo" }));
    await useApp.getState().pickRepository();
    const fetching = fetchUpdates();
    await vi.waitFor(() => expect(started).toBe(true));
    cancelSync();
    await fetching;
    expect(useChanges.getState().syncing).toBe(false);
    expect(useApp.getState().error).toBeNull();
  });
});
