import { describe, expect, it } from "vitest";
import {
  commit,
  diffStaged,
  diffUnstaged,
  discard,
  discardSelection,
  isPublished,
  listRecoveryPoints,
  restoreRecoveryPoint,
  stage,
  stageAll,
  stageSelection,
  status,
  undoLastCommit,
  unstage,
  unstageAll,
  unstageSelection,
} from "@/git";
import { createNodeGitRunner } from "@/test/git-runner";
import { temporaryRepositories } from "./helpers";

const { create, withServer } = temporaryRepositories();

// Spaces, Persian and other non-Latin names, and pathspec characters.
const NAMES = ["with space.txt", "پوشه جدید/گزارش نهایی.txt", "日本 [1].txt"];

const lines = (...rows: string[]) => rows.map((r) => `${r}\n`).join("");
const TEN = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];

describe("stage and unstage", () => {
  it("works before the first commit, with unusual names", async () => {
    const { repo, write } = create("kekenik پروژه من ");
    for (const name of NAMES) write(name, "x\n");
    await stage(repo, NAMES);
    let current = await status(repo);
    expect(current.head).toBeNull();
    expect(current.changes.map((c) => c.staged)).toEqual(["added", "added", "added"]);
    await unstage(repo, [NAMES[1]!]);
    await unstageAll(repo);
    current = await status(repo);
    expect(current.changes.every((c) => c.kind === "untracked")).toBe(true);
    await stageAll(repo);
    await commit(repo, "پیام فارسی\n\n# kept line");
    expect((await status(repo)).changes).toEqual([]);
  });

  it("matches a name literally, not as a pattern", async () => {
    const { repo, write, commit: save } = create();
    save("base", { "a[1].txt": "a", "a1.txt": "b" });
    write("a[1].txt", "changed");
    write("a1.txt", "changed");
    await stage(repo, ["a[1].txt"]);
    const staged = (await status(repo)).changes.filter((c) => c.staged);
    expect(staged.map((c) => c.path)).toEqual(["a[1].txt"]);
  });

  it("does nothing for an empty list", async () => {
    const { repo, write } = create();
    write("a.txt", "a");
    await stage(repo, []);
    await unstage(repo, []);
    expect((await status(repo)).changes[0]?.kind).toBe("untracked");
  });
});

describe("hunks and lines", () => {
  const changed = () => {
    const fixture = create();
    fixture.commit("base", { "file with space.txt": lines(...TEN) });
    const edited = ["one", ...TEN.slice(1, -1), "twelve", "added"];
    fixture.write("file with space.txt", lines(...edited));
    return fixture;
  };
  const index = (f: ReturnType<typeof changed>) => f.git("show", ":file with space.txt");

  it("stages and unstages one hunk", async () => {
    const f = changed();
    const [file] = (await diffUnstaged(f.repo)).files;
    expect(file!.hunks).toHaveLength(2);
    await stageSelection(f.repo, file!, [{ hunk: 0 }]);
    expect(index(f)).toBe(lines("one", ...TEN.slice(1)));
    const [staged] = (await diffStaged(f.repo)).files;
    await unstageSelection(f.repo, staged!, [{ hunk: 0 }]);
    expect(index(f)).toBe(lines(...TEN));
  });

  it("stages, unstages and discards single lines", async () => {
    const f = changed();
    const [file] = (await diffUnstaged(f.repo)).files;
    const added = file!.hunks[1]!.lines.findIndex((l) => l.text === "added");
    await stageSelection(f.repo, file!, [{ hunk: 1, lines: [added] }]);
    expect(index(f)).toBe(lines(...TEN, "added"));

    await stageAll(f.repo);
    const [staged] = (await diffStaged(f.repo)).files;
    const one = staged!.hunks[0]!.lines.findIndex((l) => l.text === "one");
    await unstageSelection(f.repo, staged!, [{ hunk: 0, lines: [one] }]);
    expect(index(f)).toBe(lines(...TEN.slice(1, -1), "twelve", "added"));

    f.git("reset", "--quiet");
    const [again] = (await diffUnstaged(f.repo)).files;
    const extra = again!.hunks[1]!.lines.findIndex((l) => l.text === "added");
    const point = await discardSelection(f.repo, again!, [{ hunk: 1, lines: [extra] }]);
    expect(f.read("file with space.txt")).toBe(
      lines("one", ...TEN.slice(1, -1), "twelve"),
    );
    await restoreRecoveryPoint(f.repo, point!);
    expect(f.read("file with space.txt")).toContain("added");
  });

  it("handles a missing newline at the end and CRLF endings", async () => {
    const f = create();
    f.commit("base", { "n.txt": "a\nb", "w.txt": "a\r\nb\r\n" });
    f.write("n.txt", "a\nb\nc\n");
    f.write("w.txt", "a\r\nB\r\n");
    const [n] = (await diffUnstaged(f.repo, ["n.txt"])).files;
    const c = n!.hunks[0]!.lines.findIndex((l) => l.text === "c");
    await stageSelection(f.repo, n!, [{ hunk: 0, lines: [c] }]);
    expect(f.git("show", ":n.txt")).toBe("a\nb\nc\n");
    const [w] = (await diffUnstaged(f.repo, ["w.txt"])).files;
    await stageSelection(f.repo, w!, [{ hunk: 0 }]);
    expect(f.git("show", ":w.txt")).toBe("a\r\nB\r\n");
  });

  it("works with automatic CRLF conversion, the default on Windows", async () => {
    const f = create();
    f.git("config", "core.autocrlf", "true");
    f.commit("base", { "w.txt": "a\r\nb\r\nc\r\n" });
    f.write("w.txt", "A\r\nb\r\nC\r\n");
    const [file] = (await diffUnstaged(f.repo)).files;
    const pick = (text: string) =>
      file!.hunks[0]!.lines.flatMap((l, i) =>
        l.text.replace("\r", "").toLowerCase() === text ? [i] : [],
      );
    await stageSelection(f.repo, file!, [{ hunk: 0, lines: pick("a") }]);
    expect(f.git("show", ":w.txt")).toBe("A\nb\nc\n");
    const [rest] = (await diffUnstaged(f.repo)).files;
    await discardSelection(f.repo, rest!, [{ hunk: 0 }]);
    expect(f.read("w.txt")).toBe("A\r\nb\r\nc\r\n");
  });

  it("stages part of a new file, then removes part of it again", async () => {
    const f = create();
    f.commit("base");
    f.write("تازه فایل.txt", "a\nb\nc\n");
    const [file] = (await diffUnstaged(f.repo, ["تازه فایل.txt"], { untracked: true }))
      .files;
    await stageSelection(f.repo, file!, [{ hunk: 0, lines: [0, 2] }]);
    expect(f.git("show", ":تازه فایل.txt")).toBe("a\nc\n");
    const [staged] = (await diffStaged(f.repo)).files;
    await unstageSelection(f.repo, staged!, [{ hunk: 0, lines: [0] }]);
    expect(f.git("show", ":تازه فایل.txt")).toBe("c\n");
  });

  it("stages some lines of a deleted file", async () => {
    const f = create();
    f.commit("base", { "d.txt": "a\nb\nc\n" });
    f.git("rm", "--quiet", "--cached", "d.txt");
    f.git("reset", "--quiet");
    f.write("d.txt", "");
    const fs = await import("node:fs");
    fs.rmSync(`${f.root}/d.txt`);
    const [file] = (await diffUnstaged(f.repo)).files;
    await stageSelection(f.repo, file!, [{ hunk: 0, lines: [1] }]);
    expect(f.git("show", ":d.txt")).toBe("a\nc\n");
  });
});

describe("discard", () => {
  const dirty = () => {
    const f = create();
    f.commit("base", { "a.txt": "base\n", "old.txt": "rename me\n" });
    f.write("a.txt", "staged\n");
    f.git("add", "a.txt");
    f.write("a.txt", "unstaged\n");
    f.write("new file.txt", "untracked\n");
    f.write("پوشه/دو.txt", "nested\n");
    return f;
  };

  it("keeps staged content and can bring everything back", async () => {
    const f = dirty();
    const point = await discard(f.repo, ["a.txt", "new file.txt", "پوشه/دو.txt"]);
    expect(f.read("a.txt")).toBe("staged\n");
    expect(f.exists("new file.txt")).toBe(false);
    expect((await listRecoveryPoints(f.repo))[0]).toMatchObject({ kind: "files" });
    await restoreRecoveryPoint(f.repo, point!);
    expect(f.read("a.txt")).toBe("unstaged\n");
    expect(f.read("new file.txt")).toBe("untracked\n");
    expect(f.read("پوشه/دو.txt")).toBe("nested\n");
  });

  it("returns staged, added and renamed files to the last commit", async () => {
    const f = dirty();
    f.git("mv", "old.txt", "renamed.txt");
    f.git("add", "new file.txt");
    await discard(f.repo, ["a.txt", "new file.txt", "renamed.txt"], {
      includeStaged: true,
    });
    expect(f.read("a.txt")).toBe("base\n");
    expect(f.read("old.txt")).toBe("rename me\n");
    expect(f.exists("renamed.txt")).toBe(false);
    expect(f.exists("new file.txt")).toBe(false);
  });

  it("removes a file that was only marked for adding", async () => {
    const f = create();
    f.commit("base");
    f.write("a.txt", "content\n");
    f.git("add", "--intent-to-add", "a.txt");
    const point = await discard(f.repo, ["a.txt"]);
    expect(f.exists("a.txt")).toBe(false);
    await restoreRecoveryPoint(f.repo, point!);
    expect(f.read("a.txt")).toBe("content\n");
  });

  it("works before the first commit", async () => {
    const f = create();
    f.write("a.txt", "a\n");
    const point = await discard(f.repo, ["a.txt"]);
    expect(f.exists("a.txt")).toBe(false);
    await restoreRecoveryPoint(f.repo, point!);
    expect(f.read("a.txt")).toBe("a\n");
  });
});

describe("commit", () => {
  it("amends and keeps the old commit recoverable", async () => {
    const f = create();
    const first = f.commit("typo", { "a.txt": "a" });
    const { recovery } = await commit(f.repo, "fixed", { amend: true });
    expect(recovery?.oid).toBe(first);
    expect(f.git("log", "--format=%s")).toBe("fixed\n");
  });

  it("undoes the first and a later commit, keeping changes staged", async () => {
    const f = create();
    f.commit("one", { "a.txt": "a" });
    f.commit("two", { "a.txt": "b" });
    await undoLastCommit(f.repo);
    expect((await status(f.repo)).changes[0]?.staged).toBe("modified");
    await undoLastCommit(f.repo);
    const current = await status(f.repo);
    expect(current.head).toBeNull();
    expect(current.changes[0]?.staged).toBe("added");
    await expect(undoLastCommit(f.repo)).rejects.toMatchObject({ code: "no-commits" });
  });

  it("knows when the commit is already on the server", async () => {
    const { local } = withServer();
    expect(await isPublished(local.repo)).toBe(true);
    local.commit("local only");
    expect(await isPublished(local.repo)).toBe(false);
  });

  it("explains an empty commit and a missing identity", async () => {
    const f = create();
    f.commit("base");
    await expect(commit(f.repo, "nothing")).rejects.toMatchObject({
      code: "nothing-to-commit",
    });
    await expect(commit(f.repo, "  ")).rejects.toMatchObject({ code: "empty-message" });
    f.write("a.txt", "a");
    await stageAll(f.repo);
    f.git("config", "user.useConfigOnly", "true");
    const anonymous = createNodeGitRunner({
      GIT_AUTHOR_NAME: undefined,
      GIT_AUTHOR_EMAIL: undefined,
      GIT_COMMITTER_NAME: undefined,
      GIT_COMMITTER_EMAIL: undefined,
      EMAIL: undefined,
    });
    await expect(commit({ ...f.repo, git: anonymous }, "x")).rejects.toMatchObject({
      code: "identity",
      fixes: ["set-identity"],
    });
  });

  it("explains a lock file left behind", async () => {
    const f = create();
    f.write("a.txt", "a");
    f.write(".git/index.lock", "");
    await expect(stageAll(f.repo)).rejects.toMatchObject({ code: "lock" });
  });
});

describe("diff", () => {
  it("reports binary files, renames and files too large to show", async () => {
    const f = create();
    f.commit("base", { "old name.txt": "a\nb\nc\n" });
    f.git("mv", "old name.txt", "نام تازه.txt");
    f.write("image.bin", new Uint8Array([0, 1, 2, 3]));
    f.write("huge.txt", "x\n".repeat(20_001));
    await stageAll(f.repo);
    const result = await diffStaged(f.repo);
    expect(result.tooLarge).toEqual([
      { path: "huge.txt", added: 20_001, deleted: 0, binary: false },
    ]);
    expect(result.files.find((x) => x.binary)?.path).toBe("image.bin");
    expect(result.files.find((x) => x.status === "renamed")).toMatchObject({
      path: "نام تازه.txt",
      originalPath: "old name.txt",
    });
    const untracked = create();
    untracked.write("b.bin", new Uint8Array([0]));
    const binary = await diffUnstaged(untracked.repo, ["b.bin"], { untracked: true });
    expect(binary.files[0]?.binary).toBe(true);
  });
});
