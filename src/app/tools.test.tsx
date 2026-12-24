// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { matchesShortcut } from "@/app/actions";
import { temporaryRepositories } from "@/git/tests/helpers";
import { createMemoryPlatform } from "@/platform/memory";
import type { GitRunner } from "@/platform/types";
import { useApp } from "@/stores/app";
import { useSettings } from "@/stores/settings";
import { openTool, TOOLS, useTools } from "@/stores/tools";
import { nodeFiles, nodeGitRunner } from "@/test/git-runner";

const temp = temporaryRepositories();

/** Git processes still working in a test folder, which Windows cannot delete. */
const running = new Set<Promise<unknown>>();
const git: GitRunner = {
  run(...args) {
    const result = nodeGitRunner.run(...args);
    running.add(result);
    void result.finally(() => running.delete(result)).catch(() => {});
    return result;
  },
};

beforeAll(() => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = () => {};
});

afterEach(async () => {
  cleanup();
  while (running.size) {
    await Promise.allSettled(running);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  useApp.setState(useApp.getInitialState());
  useSettings.setState(useSettings.getInitialState());
  useTools.setState(useTools.getInitialState());
});

async function start() {
  const project = temp.create();
  const base = project.commit("base commit", { "a.txt": "one\n" });
  project.commit("first change", { "b.txt": "b\n" });
  project.commit("second change", { "c.txt": "c\n" });
  project.git("remote", "add", "origin", "https://github.com/me/app.git");
  const memory = createMemoryPlatform({
    isDesktop: true,
    gitVersion: "git version 2.43.0",
    recent: [project.root],
    identity: { name: "Test", email: "test@example.com" },
  });
  render(<App platform={{ ...memory, git, files: nodeFiles }} />);
  await waitFor(() => expect(useApp.getState().repository?.head).toBeTruthy(), {
    timeout: 5000,
  });
  return { project, base };
}

const slow = { timeout: 5000 };

describe("advanced tools", () => {
  it("opens every tool without an error", async () => {
    await start();
    for (const id of TOOLS) {
      openTool(id);
      await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toBeTruthy());
      await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull(), slow);
      // There is no GitHub in this test, so only the pull request tool may fail.
      if (id !== "pull-request") expect(screen.queryByRole("alert")).toBeNull();
    }
  });

  it("tidies commits after confirming", async () => {
    const { project, base } = await start();
    openTool("rebase", { revision: base });
    const select = await screen.findByLabelText(
      "What to do with second change",
      {},
      slow,
    );
    fireEvent.change(select, { target: { value: "drop" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply changes" }));
    fireEvent.click(await screen.findByRole("button", { name: "Rewrite history" }));
    await waitFor(
      () => expect(project.git("log", "--format=%s")).toBe("first change\nbase commit\n"),
      slow,
    );
  });

  it("shows who changed a line", async () => {
    await start();
    openTool("file", { path: "a.txt", tab: "blame" });
    expect(await screen.findByLabelText("a.txt", {}, slow)).toBeTruthy();
  });
});

describe("shortcuts", () => {
  const press = (code: string, shiftKey = false) => ({
    code,
    shiftKey,
    ctrlKey: true,
    metaKey: false,
    altKey: false,
  });

  it("tells combinations apart", () => {
    expect(matchesShortcut("Mod+P", press("KeyP"), false)).toBe(true);
    expect(matchesShortcut("Mod+P", press("KeyP", true), false)).toBe(false);
    expect(matchesShortcut("Mod+Shift+P", press("KeyP", true), false)).toBe(true);
    expect(matchesShortcut("Mod+,", press("Comma"), false)).toBe(true);
    expect(matchesShortcut("Mod+P", press("KeyP"), true)).toBe(false);
  });

  it("run actions and open the help overlay", async () => {
    await start();
    // Not while typing.
    const box = document.body.appendChild(document.createElement("textarea"));
    fireEvent.keyDown(box, { code: "Digit5", ctrlKey: true });
    expect(useApp.getState().view).toBe("changes");
    box.remove();
    fireEvent.keyDown(window, { code: "Digit5", ctrlKey: true });
    expect(useApp.getState().view).toBe("tools");
    expect(useSettings.getState().recentActions[0]).toBe("view-tools");
    fireEvent.keyDown(window, { code: "F1" });
    expect(
      await screen.findByRole("dialog", { name: "Keyboard shortcuts" }),
    ).toBeTruthy();
  });
});
