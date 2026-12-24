import { describe, expect, it } from "vitest";
import {
  addRemote,
  aheadBehind,
  classify,
  cloneRepository,
  createTag,
  deleteRemoteBranch,
  deleteRemoteTag,
  directoryFromUrl,
  initRepository,
  isRepository,
  isValidRemoteUrl,
  listRemotes,
  openRepository,
  pull,
  push,
  pushTag,
  removeRemote,
  renameRemote,
  setRemoteUrl,
  status,
  type Progress,
} from "@/git";
import { nodeGitRunner } from "@/test/git-runner";
import { temporaryRepositories } from "./helpers";

const { create, folder, withServer } = temporaryRepositories();

describe("create and open", () => {
  it("initialises and validates a folder with spaces and Persian text", async () => {
    const root = folder("kekenik پوشه من ");
    expect(await isRepository(nodeGitRunner, root)).toBe(false);
    await expect(openRepository(nodeGitRunner, root)).rejects.toMatchObject({
      code: "not-a-repository",
    });
    await initRepository(nodeGitRunner, root);
    expect(await openRepository(nodeGitRunner, root)).toBe(root.replace(/\\/g, "/"));
  });

  it("clones with progress", async () => {
    const { server } = withServer();
    const parent = folder("kekenik دانلود ");
    const seen: (Progress | null)[] = [];
    const name = await cloneRepository(nodeGitRunner, parent, server, {
      directory: "پروژه من",
      onProgress: (progress) => seen.push(progress),
    });
    expect(seen.length).toBeGreaterThan(0);
    expect(await isRepository(nodeGitRunner, `${parent}/${name}`)).toBe(true);
  });

  it("refuses dangerous addresses and names", async () => {
    for (const url of ["ext::sh -c id", "-oProxy", "ftp://x/y", "a\nb"]) {
      expect(isValidRemoteUrl(url), url).toBe(false);
    }
    for (const url of [
      "https://github.com/a/b.git",
      "git@github.com:a/b",
      "C:\\repos\\x",
    ]) {
      expect(isValidRemoteUrl(url), url).toBe(true);
    }
    expect(directoryFromUrl("https://github.com/a/My.git/")).toBe("My");
    expect(directoryFromUrl("git@host:repo.git")).toBe("repo");
    await expect(
      cloneRepository(nodeGitRunner, folder(), "https://x/y.git", { directory: "../up" }),
    ).rejects.toMatchObject({ code: "invalid-name" });
  });
});

describe("remotes", () => {
  it("adds, renames, changes and removes", async () => {
    const { repo } = create();
    expect(await listRemotes(repo)).toEqual([]);
    await addRemote(repo, "origin", "https://example.invalid/a.git");
    await renameRemote(repo, "origin", "upstream");
    await setRemoteUrl(repo, "upstream", "https://example.invalid/b.git");
    expect(await listRemotes(repo)).toEqual([
      { name: "upstream", url: "https://example.invalid/b.git", pushUrl: null },
    ]);
    await removeRemote(repo, "upstream");
    expect(await listRemotes(repo)).toEqual([]);
  });
});

describe("pull and push", () => {
  it("publishes a new branch, then counts ahead and behind", async () => {
    const { local, other } = withServer();
    local.git("switch", "--quiet", "-c", "feature");
    local.commit("mine");
    expect((await push(local.repo)).published).toBe(true);
    expect((await status(local.repo)).upstream).toBe("origin/feature");
    local.git("switch", "--quiet", "main");
    other.commit("theirs");
    await push(other.repo);
    local.git("fetch", "--quiet");
    expect(await aheadBehind(local.repo, "HEAD", "origin/main")).toEqual({
      ahead: 0,
      behind: 1,
    });
    expect((await pull(local.repo)).result).toBe("done");
    expect((await pull(local.repo)).result).toBe("up-to-date");
  });

  it.each(["merge", "rebase"] as const)("handles divergence with %s", async (mode) => {
    const { local, other } = withServer();
    other.commit("theirs", { "t.txt": "t\n" });
    await push(other.repo);
    local.commit("mine", { "m.txt": "m\n" });
    await expect(push(local.repo)).rejects.toMatchObject({
      code: "push-rejected",
      fixes: ["get-changes"],
    });
    await expect(pull(local.repo)).rejects.toMatchObject({ code: "diverged" });
    expect((await pull(local.repo, mode)).result).toBe("done");
    await push(local.repo);
    expect(await aheadBehind(local.repo, "HEAD", "origin/main")).toEqual({
      ahead: 0,
      behind: 0,
    });
  });

  it("forces only over what was last fetched", async () => {
    const { local, other } = withServer();
    local.git("commit", "--quiet", "--amend", "-m", "rewritten");
    other.commit("unseen");
    await push(other.repo);
    await expect(push(local.repo, { forceWithLease: true })).rejects.toMatchObject({
      code: "stale-lease",
    });
    local.git("fetch", "--quiet");
    const { recovery } = await push(local.repo, { forceWithLease: true });
    expect(recovery?.oid).toBe(other.git("rev-parse", "HEAD").trim());
  });

  it("pushes and deletes tags and remote branches", async () => {
    const { local, server } = withServer();
    const onServer = () => local.git("ls-remote", server);
    await createTag(local.repo, "v1");
    await pushTag(local.repo, "origin", "v1");
    expect(onServer()).toContain("refs/tags/v1");
    await deleteRemoteTag(local.repo, "origin", "v1");
    local.git("push", "--quiet", "origin", "main:gone");
    const point = await deleteRemoteBranch(local.repo, "origin", "gone");
    expect(point?.kind).toBe("remote");
    expect(onServer()).not.toMatch(/v1|gone/);
  });

  it("explains a branch without upstream and a detached HEAD", async () => {
    const f = create();
    f.commit("one");
    await expect(pull(f.repo)).rejects.toMatchObject({ code: "no-upstream" });
    await expect(push(f.repo)).rejects.toMatchObject({ code: "no-remote" });
    f.git("switch", "--quiet", "--detach");
    await expect(push(f.repo)).rejects.toMatchObject({ code: "detached" });
  });
});

describe("error classifier", () => {
  it.each([
    ["auth", "fatal: Authentication failed for 'https://github.com/a/b/'"],
    [
      "auth",
      "git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository.",
    ],
    ["offline", "fatal: unable to access 'x': Could not resolve host: github.com"],
    [
      "large-file",
      "remote: error: GH001: Large files detected.\n ! [remote rejected] main -> main",
    ],
    [
      "remote-rejected",
      " ! [remote rejected] main -> main (protected branch hook declined)",
    ],
    ["unsafe-directory", "fatal: detected dubious ownership in repository"],
    ["git-failed", "something unexpected"],
  ])("recognises %s", (code, stderr) => {
    expect(classify({ stderr, stdout: "" }).code).toBe(code);
  });

  it("removes credentials from the raw output", () => {
    const error = classify({ stderr: "https://user:secret@host/x failed", stdout: "" });
    expect(error.detail).not.toContain("secret");
  });
});
