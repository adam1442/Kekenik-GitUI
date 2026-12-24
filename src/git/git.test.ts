import { afterEach, describe, expect, it } from "vitest";
import { nodeGitRunner, tempRepository } from "@/test/git-runner";
import { redact } from "./redact";
import { defaultRemote, fetchRemote, loadSnapshot } from "./workflows";

const repositories: ReturnType<typeof tempRepository>[] = [];
const create = () => {
  const repository = tempRepository();
  repositories.push(repository);
  return repository;
};
afterEach(() => repositories.splice(0).forEach((r) => r.remove()));

describe("loadSnapshot", () => {
  it("handles a repository without commits", async () => {
    const repo = create();
    const snapshot = await loadSnapshot(nodeGitRunner, repo.root);
    expect(snapshot).toMatchObject({ branch: "main", branches: [], changes: [] });
  });

  it("classifies changes, including spaces, non-Latin names and renames", async () => {
    const repo = create();
    repo.write("keep.txt", "a\n");
    repo.write("old name.txt", "same content\n");
    repo.write("gone.txt", "b\n");
    repo.git("add", ".");
    repo.git("commit", "--quiet", "-m", "first");
    repo.write("keep.txt", "changed\n");
    repo.git("mv", "old name.txt", "new name.txt");
    repo.git("rm", "--quiet", "gone.txt");
    repo.write("سلام.txt", "new\n");

    const { changes, branches } = await loadSnapshot(nodeGitRunner, repo.root);
    expect(branches).toEqual(["main"]);
    expect(changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "keep.txt", kind: "modified" }),
        expect.objectContaining({
          path: "new name.txt",
          kind: "renamed",
          originalPath: "old name.txt",
        }),
        expect.objectContaining({ path: "gone.txt", kind: "deleted" }),
        expect.objectContaining({ path: "سلام.txt", kind: "untracked" }),
      ]),
    );
    expect(changes).toHaveLength(4);
  });

  it("reports conflicts and a detached HEAD", async () => {
    const repo = create();
    const commit = (text: string) => {
      repo.write("f.txt", text);
      repo.git("add", ".");
      repo.git("commit", "--quiet", "-m", text);
    };
    commit("base");
    repo.git("switch", "--quiet", "-c", "other");
    commit("theirs");
    repo.git("switch", "--quiet", "main");
    commit("ours");
    expect(() => repo.git("merge", "--quiet", "other")).toThrow();
    const conflicted = await loadSnapshot(nodeGitRunner, repo.root);
    expect(conflicted.changes).toMatchObject([{ path: "f.txt", kind: "conflicted" }]);

    repo.git("merge", "--abort");
    repo.git("switch", "--quiet", "--detach");
    expect((await loadSnapshot(nodeGitRunner, repo.root)).branch).toBeNull();
  });

  it("counts incoming commits after a fetch", async () => {
    const origin = create();
    origin.write("a.txt", "1\n");
    origin.git("add", ".");
    origin.git("commit", "--quiet", "-m", "one");
    const clone = create();
    clone.git("remote", "add", "origin", origin.root);
    clone.git("fetch", "--quiet", "origin");
    clone.git("reset", "--quiet", "--hard", "origin/main");
    clone.git("branch", "--quiet", "--set-upstream-to=origin/main");
    origin.git("commit", "--quiet", "--allow-empty", "-m", "two");

    const before = await loadSnapshot(nodeGitRunner, clone.root);
    expect(defaultRemote(before)).toBe("origin");
    await fetchRemote(nodeGitRunner, clone.root, "origin");
    expect((await loadSnapshot(nodeGitRunner, clone.root)).behind).toBe(1);
  });

  it("throws the raw output when Git fails", async () => {
    const repo = create();
    await expect(fetchRemote(nodeGitRunner, repo.root, "missing")).rejects.toMatchObject({
      code: "remote-not-found",
    });
  });
});

describe("redact", () => {
  it("hides URL credentials, tokens and authorization headers", () => {
    const text = [
      "https://user:secret@github.com/a/b.git",
      `token ghp_${"a".repeat(36)}`,
      "Authorization: Basic dXNlcjpwYXNz",
    ].join("\n");
    expect(redact(text)).not.toMatch(/secret|ghp_a|dXNl/);
  });
});
