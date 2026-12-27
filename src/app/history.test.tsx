// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { branchFrom, resetTo, revertCommit } from "@/features/history/actions";
import { inCurrentBranch } from "@/features/history/menu";
import { temporaryRepositories } from "@/git/tests/helpers";
import { createMemoryPlatform } from "@/platform/memory";
import type { GitRunner } from "@/platform/types";
import { useApp } from "@/stores/app";
import { useHistory, WORKING } from "@/stores/history";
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
  Element.prototype.scrollTo = () => {};
  // jsdom has no layout; the virtual lists need a size to show rows.
  for (const key of ["clientHeight", "clientWidth", "offsetWidth", "offsetHeight"]) {
    Object.defineProperty(HTMLElement.prototype, key, { get: () => 600 });
  }
});

afterEach(async () => {
  cleanup();
  while (running.size) {
    await Promise.allSettled(running);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  useApp.setState(useApp.getInitialState());
  useHistory.setState(useHistory.getInitialState());
  useSettings.setState(useSettings.getInitialState());
});

const row = (text: RegExp) => screen.getByRole("option", { name: text });
const oids = () => useHistory.getState().layout!.rows.map((r) => r.commit.oid);

async function openHistory() {
  const project = temp.create();
  const base = project.commit("base commit", { "a.txt": "one\n" });
  project.git("switch", "--quiet", "--create", "feature/x");
  const side = project.commit("side work", { "side.txt": "s\n" });
  project.git("switch", "--quiet", "main");
  const tip = project.commit("main work", { "a.txt": "two\n" });
  project.write("a.txt", "three\n");
  const memory = createMemoryPlatform({
    isDesktop: true,
    gitVersion: "git 2",
    pick: project.root,
  });
  render(<App platform={{ ...memory, git, files: nodeFiles }} />);
  await waitFor(() => expect(useApp.getState().platform).not.toBeNull());
  await useApp.getState().pickRepository();
  useApp.getState().setView("history");
  await waitFor(() => row(/main work/), { timeout: 5000 });
  return { project, base, side, tip };
}

describe("history screen", () => {
  it("shows the graph with working changes on the main lane", async () => {
    const { tip, side, base } = await openHistory();
    expect(oids()[0]).toBe(WORKING);
    const rows = useHistory.getState().layout!.rows;
    const lane = (oid: string) => rows.find((r) => r.commit.oid === oid)!.lane;
    expect([lane(WORKING), lane(tip), lane(base), lane(side)]).toEqual([0, 0, 0, 1]);
    expect(row(/Working changes/).textContent).toContain("1 file not committed");
    // Only the last part of a branch name is shown.
    const sideRow = row(/side work/);
    expect(sideRow.textContent).not.toContain("feature/");
    expect(within(sideRow).getByTitle("feature/x").textContent).toBe("x");

    expect(inCurrentBranch(rows, tip, base)).toBe(true);
    expect(inCurrentBranch(rows, tip, side)).toBe(false);
  });

  it("counts the files of a commit and filters by kind", async () => {
    await openHistory();
    fireEvent.click(row(/main work/));
    const modified = await screen.findByRole("button", { name: /^Modified\s*1/ });
    expect(screen.getByRole("button", { name: /^New\s*0/ })).toHaveProperty(
      "disabled",
      true,
    );
    fireEvent.click(modified);
    expect(modified.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /a\.txt/ })).toBeTruthy();
  });

  it("inspects a commit and moves with the keyboard", async () => {
    const { tip } = await openHistory();
    fireEvent.click(row(/main work/));
    await waitFor(() => expect(screen.getAllByText("a.txt").length).toBeGreaterThan(0));
    // Only the list is on the right; changes open over the graph.
    expect(screen.queryByText("two")).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: /a\.txt/ }));
    await waitFor(() => expect(screen.getByText("two")).toBeTruthy(), { timeout: 5000 });
    expect(screen.getByRole("listbox").closest("[inert]")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("two")).toBeNull();
    expect(screen.getByRole("button", { name: "Revert commit" })).toBeTruthy();
    const list = screen.getByRole("listbox");
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(useHistory.getState().selected).not.toBe(tip);
    fireEvent.keyDown(list, { key: "Home" });
    expect(useHistory.getState().selected).toBe(WORKING);
  });

  it("folds the details away and brings them back", async () => {
    await openHistory();
    fireEvent.click(row(/main work/));
    await screen.findByRole("button", { name: "Revert commit" });
    fireEvent.click(screen.getByRole("button", { name: "Hide details" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Show details" })));
    expect(screen.queryByRole("button", { name: "Revert commit" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show details" }));
    await screen.findByRole("button", { name: "Revert commit" });
    expect(useHistory.getState().selected).not.toBeNull();
  });

  it("searches by file name and filters by branch", async () => {
    const { side } = await openHistory();
    await useHistory.getState().search("side.txt");
    expect(useHistory.getState().results!.hits.map((h) => h.commit.oid)).toEqual([side]);
    await useHistory.getState().search("");

    useHistory.getState().setFilter("refs/heads/feature/x");
    await waitFor(() => expect(useHistory.getState().layout?.rows).toHaveLength(2));
  });

  it("creates a branch, reverts and resets with undo possible", async () => {
    const { project, base, tip } = await openHistory();
    const head = () => project.git("rev-parse", "HEAD").trim();
    expect(await branchFrom(base, "from-base", false)).toBe(true);
    expect(project.git("rev-parse", "from-base").trim()).toBe(base);

    project.git("checkout", "--quiet", "--", "a.txt");
    await revertCommit(tip, false);
    expect(project.read("a.txt")).toBe("one\n");

    await resetTo(base, "hard");
    expect(head()).toBe(base);
    expect(project.git("for-each-ref", "refs/kekenik")).toContain("reset-hard");
    await waitFor(() => expect(oids()).toContain(tip));
  });
});

describe("paging", () => {
  it("reads older pages until the wanted commit is shown", async () => {
    const project = temp.create();
    const first = project.commit("first");
    const stream = Array.from(
      { length: 700 },
      (_, i) =>
        `commit refs/heads/main\ncommitter a <a@b.c> ${1_800_000_000 + i} +0000\ndata 1\nx\n` +
        (i ? "" : `from ${first}\n`),
    ).join("");
    const { execFileSync } = await import("node:child_process");
    execFileSync("git", ["fast-import", "--quiet"], { cwd: project.root, input: stream });
    const repository = {
      path: project.root,
      name: "p",
      branch: "main",
      head: project.git("rev-parse", "HEAD").trim(),
      upstream: null,
      ahead: 0,
      behind: 0,
      changes: [],
      branches: ["main"],
      remotes: [],
    };
    const memory = createMemoryPlatform({ isDesktop: true });
    useApp.setState({ platform: { ...memory, git, files: nodeFiles }, repository });
    await useHistory.getState().load(repository);
    expect(oids()).toHaveLength(500);
    expect(useHistory.getState().hasMore).toBe(true);
    expect(await useHistory.getState().show(first)).toBe(true);
    expect(oids()).toHaveLength(701);
    expect(useHistory.getState().hasMore).toBe(false);
    expect(useHistory.getState().layout!.width).toBe(1);
  });
});
