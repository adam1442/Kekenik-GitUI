import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyChoice,
  applyEdit,
  branchOverview,
  conflictBlocks,
  conflictSides,
  conflictVersions,
  currentOperation,
  listConflicts,
  merge,
  mergePreview,
  rebase,
  resolveWithText,
  takeSide,
} from "@/git";
import { temporaryRepositories } from "./helpers";

const { create } = temporaryRepositories();
const read = (root: string, file: string) => readFileSync(path.join(root, file));

function diverged(base: string, theirs: string, ours: string, file = "a.txt") {
  const f = create();
  f.git("config", "core.autocrlf", "false");
  f.commit("base", { [file]: base });
  f.git("switch", "--quiet", "-c", "other");
  f.commit("their change", { [file]: theirs });
  f.git("switch", "--quiet", "main");
  f.commit("our change", { [file]: ours });
  return f;
}

describe("conflict markers", () => {
  const text = "a\n<<<<<<< HEAD\nmine\n||||||| base\nold\n=======\nyours\n>>>>>>> x\nz";

  it("takes one side or both, block by block", () => {
    expect(conflictBlocks(text)).toMatchObject([{ ours: "mine\n", theirs: "yours\n" }]);
    expect(applyChoice(text, 0, "ours")).toBe("a\nmine\nz");
    expect(applyChoice(text, 0, "theirs")).toBe("a\nyours\nz");
    expect(applyChoice(text + "\n" + text, 1, "both")).toBe(`${text}\na\nmine\nyours\nz`);
  });

  it("leaves an unfinished marker alone", () => {
    expect(conflictBlocks("<<<<<<< HEAD\nno end\n=======\n")).toEqual([]);
  });

  it("keeps line endings when the text is edited", () => {
    expect(applyEdit("a\r\nb\r\nc", "a\nB\nnew\nc")).toBe("a\r\nB\r\nnew\r\nc");
    expect(applyEdit("a\nb\r\nc\n", "a\nb\nc!\n")).toBe("a\nb\r\nc!\n");
  });

  it("keeps CRLF, the byte order mark and non-UTF-8 bytes of a real merge", async () => {
    const f = create();
    f.git("config", "core.autocrlf", "false");
    const commit = (word: string) => {
      const data = Buffer.from(`\xef\xbb\xbftitle \xe9\r\n${word}\r\nend\r\n`, "latin1");
      writeFileSync(path.join(f.root, "a.txt"), data);
      f.git("add", "a.txt");
      f.git("commit", "--quiet", "-m", word);
    };
    commit("base");
    f.git("switch", "--quiet", "-c", "other");
    commit("theirs");
    f.git("switch", "--quiet", "main");
    commit("ours");
    expect((await merge(f.repo, "other")).result).toBe("conflicts");
    const { current } = await conflictVersions(f.repo, "a.txt");
    await resolveWithText(f.repo, "a.txt", applyChoice(current!, 0, "both"));
    expect(read(f.root, "a.txt")).toEqual(
      Buffer.from("\xef\xbb\xbftitle \xe9\r\nours\r\ntheirs\r\nend\r\n", "latin1"),
    );
  });
});

describe("sides", () => {
  it("names both branches of a merge", async () => {
    const f = diverged("base\n", "theirs\n", "ours\n");
    await merge(f.repo, "other");
    expect(await conflictSides(f.repo, "merge", "main")).toEqual({
      mine: { side: "ours", name: "main" },
      other: { side: "theirs", name: "other" },
    });
  });

  it("swaps them during a rebase, where Git calls the user's work theirs", async () => {
    const f = diverged("base\n", "theirs\n", "ours\n");
    expect((await rebase(f.repo, "other")).result).toBe("conflicts");
    expect(await currentOperation(f.repo)).toBe("rebase");
    expect(await conflictSides(f.repo, "rebase", null)).toEqual({
      mine: { side: "theirs", name: "main" },
      other: { side: "ours", name: "other" },
    });
    expect((await conflictVersions(f.repo, "a.txt")).theirs).toBe("ours\n");
  });
});

describe("delete, modify and binary conflicts", () => {
  it.each(["ours", "theirs"] as const)("can take the %s side", async (side) => {
    const f = create();
    f.commit("base", { "gone.txt": "base\n", "b.bin": "\0base" });
    f.git("switch", "--quiet", "-c", "other");
    f.commit("edit", { "gone.txt": "edited\n", "b.bin": "\0theirs" });
    f.git("switch", "--quiet", "main");
    f.git("rm", "--quiet", "gone.txt");
    f.commit("delete", { "b.bin": "\0ours" });
    await merge(f.repo, "other");
    expect((await conflictVersions(f.repo, "b.bin")).binary).toBe(true);
    await takeSide(f.repo, "gone.txt", side);
    await takeSide(f.repo, "b.bin", side);
    expect(await listConflicts(f.repo)).toEqual([]);
    expect(read(f.root, "b.bin").toString()).toBe(`\0${side}`);
    const files = f.git("ls-files");
    expect(files.includes("gone.txt")).toBe(side === "theirs");
  });
});

describe("branch overview and merge preview", () => {
  it("marks merged branches and predicts conflicts without touching files", async () => {
    const f = diverged("base\n", "theirs\n", "ours\n");
    f.git("branch", "old", "HEAD~1");
    const { merged } = await branchOverview(f.repo);
    expect(merged.has("refs/heads/old")).toBe(true);
    expect(merged.has("refs/heads/other")).toBe(false);
    const preview = await mergePreview(f.repo, "other");
    expect(preview).toMatchObject({ incoming: 1, own: 1, files: 1 });
    expect(preview.subjects).toEqual(["their change"]);
    // Old Git versions cannot try a merge in advance.
    if (preview.conflicts) expect(preview.conflicts).toEqual(["a.txt"]);
    expect(read(f.root, "a.txt").toString()).toBe("ours\n");
    expect(await mergePreview(f.repo, "old")).toMatchObject({ incoming: 0 });
  });
});
