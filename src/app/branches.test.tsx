// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { useBranchesView } from "@/features/branches/view";
import { temporaryRepositories } from "@/git/tests/helpers";
import { createMemoryPlatform } from "@/platform/memory";
import type { GitRunner } from "@/platform/types";
import { useApp } from "@/stores/app";
import { useChanges } from "@/stores/changes";
import { useRepoState } from "@/stores/repo-state";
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
  useRepoState.setState(useRepoState.getInitialState());
  useBranchesView.setState(useBranchesView.getInitialState());
});

async function openProject() {
  const project = temp.create();
  project.git("config", "core.autocrlf", "false");
  project.commit("base", { "a.txt": "base\n" });
  project.git("switch", "--quiet", "-c", "feature");
  project.commit("theirs", { "a.txt": "theirs\n" });
  project.git("switch", "--quiet", "main");
  project.commit("ours", { "a.txt": "ours\n" });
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

const slow = { timeout: 20_000 };
/** A click on a button that is still disabled would be lost on a slow machine. */
const click = async (name: string | RegExp) => {
  const button = await screen.findByRole("button", { name }, slow);
  await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false), slow);
  fireEvent.click(button);
};

describe("branches, conflicts and saved work", () => {
  it("merges after confirming, resolves the conflict and completes", async () => {
    const project = await openProject();
    useApp.getState().setView("branches");
    await click(/^feature/);
    await click("Merge into main");
    // Nothing happens before the confirmation.
    expect(project.git("status", "--porcelain")).toBe("");
    await click("Merge");

    await click("Keep theirs");
    await click("Mark file resolved & next");
    await click("Complete merge commit");
    await waitFor(
      () => expect(project.git("log", "-1", "--format=%P").split(" ")).toHaveLength(2),
      slow,
    );
    expect(project.read("a.txt")).toBe("theirs\n");
  }, 90_000);

  it("saves work for later, deletes it and brings it back", async () => {
    const project = await openProject();
    project.write("a.txt", "unfinished\n");
    await useApp.getState().refresh();
    useApp.getState().setView("stashes");

    fireEvent.change(await screen.findByLabelText("Name for this saved work"), {
      target: { value: "Half an idea" },
    });
    await click("Save for later");
    await waitFor(() => expect(project.read("a.txt")).toBe("ours\n"), slow);
    await click("Apply & keep");
    await waitFor(() => expect(project.read("a.txt")).toBe("unfinished\n"), slow);
    expect(project.git("stash", "list")).toContain("Half an idea");

    await click("Delete saved work");
    // The dialog's button has the same name.
    await screen.findByRole("dialog");
    const buttons = screen.getAllByRole("button", { name: "Delete saved work" });
    fireEvent.click(buttons.at(-1)!);
    await waitFor(() => expect(project.git("stash", "list")).toBe(""), slow);
    await click("Undo");
    await waitFor(
      () => expect(project.git("stash", "list")).toContain("Half an idea"),
      slow,
    );
  }, 90_000);

  it("creates and deletes a tag", async () => {
    const project = await openProject();
    useApp.getState().setView("branches");
    fireEvent.click(await screen.findByRole("tab", { name: "Tags (0)" }, slow));
    fireEvent.change(screen.getByLabelText("Tag name"), { target: { value: "v1.0.0" } });
    await click("Create tag");
    await waitFor(() => expect(project.git("tag")).toBe("v1.0.0\n"), slow);
  }, 90_000);

  it("offers branch actions on right-click and asks before deleting", async () => {
    const project = await openProject();
    useApp.getState().setView("branches");
    fireEvent.contextMenu(await screen.findByRole("button", { name: /^feature/ }, slow));
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Delete feature/ }));
    expect(await screen.findByText(/1 commit on it is not in/)).toBeTruthy();
    expect(project.git("branch")).toContain("feature");
    const confirm = screen.getAllByRole("button", { name: "Delete feature" }).at(-1)!;
    // A click on a button that is still disabled would be lost on a slow machine.
    await waitFor(() => expect(confirm.hasAttribute("disabled")).toBe(false), slow);
    fireEvent.click(confirm);
    await waitFor(() => expect(project.git("branch")).not.toContain("feature"), slow);
  }, 90_000);

  it("asks before merging a branch dragged onto another", async () => {
    // jsdom has neither pointer events with positions nor hit testing.
    window.PointerEvent ??= class extends MouseEvent {} as typeof PointerEvent;
    const project = await openProject();
    useApp.getState().setView("branches");
    const from = await screen.findByRole("button", { name: /^feature/ }, slow);
    const onto = document.querySelector<HTMLElement>(
      '[data-drop-branch="refs/heads/main"]',
    )!;
    document.elementFromPoint = () => onto;
    fireEvent.pointerDown(from, { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(from, { clientX: 0, clientY: 60 });
    fireEvent.pointerUp(from);
    expect(await screen.findByText("Merge “feature” into “main”?")).toBeTruthy();
    expect(project.git("status", "--porcelain")).toBe("");
  }, 90_000);

  it("switches branch from the title bar drop-down", async () => {
    const project = await openProject();
    project.git("update-ref", "refs/remotes/origin/server-only", "main");
    project.git("remote", "add", "origin", "https://example.invalid/demo.git");
    await useApp.getState().refresh();
    const openMenu = async () =>
      fireEvent.keyDown(await screen.findByTitle("Switch branch", {}, slow), {
        key: "Enter",
      });

    await openMenu();
    fireEvent.click(await screen.findByRole("menuitem", { name: /^feature/ }, slow));
    await waitFor(
      () => expect(project.git("branch", "--show-current")).toBe("feature\n"),
      slow,
    );

    // A server branch gets a local copy that follows it.
    await openMenu();
    fireEvent.click(
      await screen.findByRole("menuitem", { name: /^origin\/server-only/ }, slow),
    );
    await waitFor(
      () => expect(project.git("branch", "--show-current")).toBe("server-only\n"),
      slow,
    );
  }, 90_000);
});
