import { describe, expect, it } from "vitest";
import {
  blame,
  checkoutRemoteBranch,
  commitFiles,
  createBranch,
  createTag,
  deleteBranch,
  deleteTag,
  diffCommit,
  fileHistory,
  getCommit,
  isValidRefName,
  listRecoveryPoints,
  listRefs,
  listSubmodules,
  log,
  reflog,
  renameBranch,
  restoreRecoveryPoint,
  setUpstream,
  status,
  switchBranch,
  switchToCommit,
} from "@/git";
import { temporaryRepositories } from "./helpers";

const { create, withServer } = temporaryRepositories();

describe("log", () => {
  it("is empty in a new project", async () => {
    const { repo } = create();
    expect(await log(repo)).toEqual({ commits: [], hasMore: false });
    expect(await log(repo, { all: true })).toEqual({ commits: [], hasMore: false });
    expect(await reflog(repo)).toEqual([]);
  });

  it("pages through all refs and hides Kekenik's own", async () => {
    const f = create();
    f.commit("one", { "a.txt": "1\n" });
    f.git("switch", "--quiet", "-c", "side/شاخه");
    f.commit("side work\n\nbody line\nمتن", { "b.txt": "b\n" });
    f.git("switch", "--quiet", "main");
    f.commit("two", { "a.txt": "2\n" });
    f.git("tag", "v1");
    f.git("update-ref", "refs/kekenik/backup/1-1/head/x", "HEAD");
    const first = await log(f.repo, { all: true, limit: 2 });
    expect(first.hasMore).toBe(true);
    const rest = await log(f.repo, { all: true, limit: 2, skip: 2 });
    expect(rest.hasMore).toBe(false);
    const commits = [...first.commits, ...rest.commits];
    expect(commits.map((c) => c.subject).sort()).toEqual(["one", "side work", "two"]);
    const two = commits.find((c) => c.subject === "two")!;
    expect(two.refs).toEqual(["HEAD", "refs/heads/main", "refs/tags/v1"]);
    const side = commits.find((c) => c.subject === "side work")!;
    expect(side.body).toBe("body line\nمتن");
    expect(side.parents).toHaveLength(1);
  });

  it("shows a commit's files and diff, including the first and a merge", async () => {
    const f = create();
    const root = f.commit("root", { "a.txt": "a\n" });
    f.git("switch", "--quiet", "-c", "other");
    f.commit("other", { "b.txt": "b\n" });
    f.git("switch", "--quiet", "main");
    f.commit("main", { "c.txt": "c\n" });
    f.git("merge", "--quiet", "--no-edit", "other");
    const merge = await getCommit(f.repo, "HEAD");
    expect(merge.parents).toHaveLength(2);
    expect(await commitFiles(f.repo, merge)).toEqual([{ path: "b.txt", kind: "added" }]);
    const first = await getCommit(f.repo, root);
    expect((await diffCommit(f.repo, first)).files[0]?.path).toBe("a.txt");
  });

  it("follows a file through a rename and blames its lines", async () => {
    const f = create();
    f.commit("create", { "نام قدیم.txt": "1\n2\n3\n4\n" });
    f.git("mv", "نام قدیم.txt", "new name.txt");
    f.commit("rename");
    f.commit("edit", { "new name.txt": "1\n2\n3\nfour\n" });
    const history = await fileHistory(f.repo, "new name.txt");
    expect(history.map((c) => c.subject)).toEqual(["edit", "rename", "create"]);
    expect(history[1]!.files[0]).toEqual({
      kind: "renamed",
      originalPath: "نام قدیم.txt",
      path: "new name.txt",
    });
    const rows = await blame(f.repo, "new name.txt");
    expect(rows.map((r) => r.summary)).toEqual(["create", "create", "create", "edit"]);
    expect(rows[3]).toMatchObject({ line: 4, text: "four", author: "Test" });
    expect((await reflog(f.repo))[0]?.selector).toBe("HEAD@{0}");
  });
});

describe("branches", () => {
  it("creates, switches, renames and lists", async () => {
    const f = create();
    const first = f.commit("one");
    await createBranch(f.repo, "ویژگی/ورود");
    expect((await status(f.repo)).branch).toBe("ویژگی/ورود");
    await switchBranch(f.repo, "main");
    await createBranch(f.repo, "later", { switchTo: false });
    await renameBranch(f.repo, "later", "renamed");
    const refs = await listRefs(f.repo);
    expect(refs.map((r) => r.name).sort()).toEqual(["main", "renamed", "ویژگی/ورود"]);
    expect(refs.find((r) => r.current)?.name).toBe("main");
    await switchToCommit(f.repo, first);
    expect((await status(f.repo)).branch).toBeNull();
  });

  it("validates names the way git does", async () => {
    const f = create();
    f.commit("one");
    for (const name of [
      "a b",
      "-x",
      "a..b",
      ".a",
      "a/.b",
      "a.lock",
      "a~1",
      "a/",
      "@{1}",
      "",
    ]) {
      expect(isValidRefName(name), name).toBe(false);
    }
    expect(isValidRefName("feature/ورود-2")).toBe(true);
    await expect(createBranch(f.repo, "a b")).rejects.toMatchObject({
      code: "invalid-name",
    });
    await createBranch(f.repo, "x");
    await expect(createBranch(f.repo, "x")).rejects.toMatchObject({
      code: "already-exists",
    });
  });

  it("protects unmerged work when deleting", async () => {
    const f = create();
    f.commit("one");
    await createBranch(f.repo, "work");
    const tip = f.commit("only here");
    await switchBranch(f.repo, "main");
    await expect(deleteBranch(f.repo, "work")).rejects.toMatchObject({
      code: "not-merged",
      fixes: ["force-delete"],
    });
    const point = await deleteBranch(f.repo, "work", { force: true });
    expect(point.oid).toBe(tip);
    await restoreRecoveryPoint(f.repo, point, "work");
    expect(f.git("rev-parse", "work").trim()).toBe(tip);
    expect((await listRecoveryPoints(f.repo)).length).toBeGreaterThan(0);
  });

  it("refuses to switch over unsaved changes", async () => {
    const f = create();
    f.commit("one", { "a.txt": "1" });
    await createBranch(f.repo, "other");
    f.commit("two", { "a.txt": "2" });
    f.write("a.txt", "unsaved");
    await expect(switchBranch(f.repo, "main")).rejects.toMatchObject({
      code: "dirty-tree",
    });
  });

  it("tracks remote branches", async () => {
    const { local, other } = withServer();
    other.git("switch", "--quiet", "-c", "shared");
    other.commit("shared work");
    other.git("push", "--quiet", "origin", "shared");
    local.git("fetch", "--quiet", "origin");
    await checkoutRemoteBranch(local.repo, "origin/shared", "shared");
    local.commit("mine");
    let shared = (await listRefs(local.repo)).find((r) => r.name === "shared")!;
    expect(shared).toMatchObject({ upstream: "origin/shared", ahead: 1, behind: 0 });
    await setUpstream(local.repo, "shared", null);
    shared = (await listRefs(local.repo)).find((r) => r.name === "shared")!;
    expect(shared.upstream).toBeNull();
    await setUpstream(local.repo, "shared", "origin/main");
    expect((await status(local.repo)).upstream).toBe("origin/main");
  });
});

describe("tags and submodules", () => {
  it("creates, deletes and restores tags", async () => {
    const f = create();
    const head = f.commit("one");
    await createTag(f.repo, "light");
    await createTag(f.repo, "نسخه-۱", { message: "first release" });
    const tags = (await listRefs(f.repo)).filter((r) => r.type === "tag");
    expect(tags).toHaveLength(2);
    expect(tags.find((t) => t.name === "نسخه-۱")).toMatchObject({
      annotated: true,
      oid: head,
      subject: "first release",
    });
    const point = await deleteTag(f.repo, "نسخه-۱");
    await restoreRecoveryPoint(f.repo, point);
    expect(f.git("cat-file", "-t", "refs/tags/نسخه-۱")).toBe("tag\n");
  });

  it("reports submodules without entering them", async () => {
    const library = create();
    const oid = library.commit("lib", { "l.txt": "l" });
    const f = create();
    f.commit("one");
    f.git(
      "-c",
      "protocol.file.allow=always",
      "submodule",
      "add",
      "--quiet",
      library.root,
      "libs/my lib",
    );
    f.commit("add submodule");
    expect(await listSubmodules(f.repo)).toEqual([
      {
        path: "libs/my lib",
        oid,
        commitChanged: false,
        modified: false,
        untracked: false,
      },
    ]);
    f.write("libs/my lib/l.txt", "changed");
    expect((await listSubmodules(f.repo))[0]?.modified).toBe(true);
  });
});
