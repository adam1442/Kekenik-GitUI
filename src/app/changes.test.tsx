// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { commitStaged, discardFiles, ignore } from "@/features/changes/operations";
import { pushChanges } from "@/features/sync/operations";
import { temporaryRepositories } from "@/git/tests/helpers";
import { createMemoryPlatform } from "@/platform/memory";
import type { GitRunner } from "@/platform/types";
import { useApp } from "@/stores/app";
import { useChanges } from "@/stores/changes";
import { useSettings } from "@/stores/settings";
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
  // jsdom has no layout; the virtual lists need a size to show rows.
  for (const key of ["clientHeight", "clientWidth", "offsetWidth"]) {
    Object.defineProperty(HTMLElement.prototype, key, { get: () => 600 });
  }
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    get(this: HTMLElement) {
      return this.dataset.index === undefined ? 600 : 22;
    },
  });
});

afterEach(async () => {
  cleanup();
  // Includes commands started by the ones that just finished.
  while (running.size) {
    await Promise.allSettled(running);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  useApp.setState(useApp.getInitialState());
  useChanges.setState(useChanges.getInitialState());
  useSettings.setState(useSettings.getInitialState());
});

async function openProject() {
  const project = temp.create();
  project.commit("first", { "a.txt": "one\ntwo\n" });
  project.write("a.txt", "one\nTWO\n");
  const memory = createMemoryPlatform({
    isDesktop: true,
    gitVersion: "git 2",
    pick: project.root,
  });
  render(<App platform={{ ...memory, git, files: nodeFiles }} />);
  await waitFor(() => expect(useApp.getState().platform).not.toBeNull());
  await useApp.getState().pickRepository();
  return project;
}

const changes = () => useApp.getState().repository!.changes;
const slow = { timeout: 8000 };

describe("changes screen", () => {
  it("includes a file, keeps the draft and commits with Ctrl+Enter", async () => {
    const project = await openProject();
    const box = await screen.findByRole("checkbox", {
      name: "Include a.txt in the snapshot",
    });
    expect(await screen.findByText("Include block", {}, slow)).toBeTruthy();
    fireEvent.click(box);
    await waitFor(() => expect(changes()[0]!.staged).toBe("modified"), slow);

    const summary = screen.getByPlaceholderText("What did you change?");
    fireEvent.change(summary, { target: { value: "Shout" } });
    expect(useSettings.getState().drafts[project.root]?.summary).toBe("Shout");
    fireEvent.keyDown(summary, { key: "Enter", ctrlKey: true });

    await waitFor(() => expect(changes()).toEqual([]), slow);
    expect(project.git("log", "-1", "--format=%s").trim()).toBe("Shout");
    expect(useSettings.getState().drafts[project.root]).toBeUndefined();
  }, 20_000);

  it("includes single lines", async () => {
    const project = await openProject();
    fireEvent.click(
      await screen.findByRole(
        "button",
        { name: "Select removed line 2", pressed: false },
        slow,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Include 1 line" }));
    await waitFor(() => expect(changes()[0]!.staged).toBe("modified"), slow);
    // Only the removal of the old line was chosen.
    expect(project.git("show", ":a.txt")).toBe("one\n");
  }, 20_000);

  it("asks before discarding, and discards with a safety copy", async () => {
    const project = await openProject();
    fireEvent.click(await screen.findByRole("button", { name: "Discard changes…" }));
    fireEvent.click(await screen.findByRole("button", { name: "Discard 1 file" }));
    await waitFor(() => expect(changes()).toEqual([]), slow);
    expect(project.read("a.txt")).toBe("one\ntwo\n");
    expect(project.git("for-each-ref", "refs/kekenik/backup")).not.toBe("");
  }, 20_000);

  it("ignores a new file and publishes a branch", async () => {
    const project = await openProject();
    const server = temp.folder("server ");
    project.git("init", "--bare", "--quiet", server);
    project.git("remote", "add", "origin", server);
    project.write("secret.log", "x");
    await ignore("secret.log");
    expect(project.read(".gitignore")).toBe("/secret.log\n");
    await discardFiles(changes());
    await useApp.getState().refresh();

    await pushChanges();
    expect(useApp.getState().repository).toMatchObject({
      upstream: "origin/main",
      ahead: 0,
    });
    // Committing without anything included reports an error and keeps going.
    expect(
      await commitStaged({ summary: "x", description: "", coauthors: "" }, false),
    ).toBe(false);
  }, 20_000);
});
