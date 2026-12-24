import { describe, expect, it } from "vitest";
import {
  abortOperation,
  applyStash,
  cherryPick,
  conflictVersions,
  continueOperation,
  currentOperation,
  dropStash,
  listConflicts,
  listStashes,
  markResolved,
  merge,
  popStash,
  rebase,
  reset,
  resolveWithText,
  restoreRecoveryPoint,
  revert,
  saveStash,
  skipCommit,
  stashDiff,
  status,
  takeSide,
} from "@/git";
import { temporaryRepositories } from "./helpers";

const { create } = temporaryRepositories();
const FILE = "فایل مشترک.txt";

/** `main` and `other` both changed the same line. */
function diverged() {
  const f = create();
  f.commit("base", { [FILE]: "base\n" });
  f.git("switch", "--quiet", "-c", "other");
  const theirs = f.commit("theirs", { [FILE]: "theirs\n" });
  f.git("switch", "--quiet", "main");
  const ours = f.commit("ours", { [FILE]: "ours\n" });
  return { ...f, ours, theirs };
}

describe("merge", () => {
  it("reports up to date and fast-forward", async () => {
    const f = create();
    f.commit("one");
    f.git("switch", "--quiet", "-c", "next");
    f.commit("two");
    f.git("switch", "--quiet", "main");
    expect((await merge(f.repo, "next", "ff-only")).result).toBe("done");
    expect((await merge(f.repo, "next")).result).toBe("up-to-date");
  });

  it("refuses fast-forward only when both sides moved", async () => {
    const f = diverged();
    await expect(merge(f.repo, "other", "ff-only")).rejects.toMatchObject({
      code: "diverged",
    });
  });

  it("shows both sides of a conflict, resolves it and continues", async () => {
    const f = diverged();
    expect((await merge(f.repo, "other")).result).toBe("conflicts");
    expect(await currentOperation(f.repo)).toBe("merge");
    expect(await listConflicts(f.repo)).toEqual([{ path: FILE, type: "both-modified" }]);
    const versions = await conflictVersions(f.repo, FILE);
    expect(versions).toMatchObject({
      base: "base\n",
      ours: "ours\n",
      theirs: "theirs\n",
    });
    expect(versions.current).toContain("<<<<<<<");
    await expect(continueOperation(f.repo)).rejects.toMatchObject({ code: "conflicts" });
    await expect(markResolved(f.repo, FILE)).rejects.toMatchObject({
      code: "markers-remain",
    });
    await resolveWithText(f.repo, FILE, "both\n");
    expect((await continueOperation(f.repo)).result).toBe("done");
    expect(await currentOperation(f.repo)).toBeNull();
    expect(f.read(FILE)).toBe("both\n");
  });

  it("aborts and keeps the work done while resolving", async () => {
    const f = diverged();
    await merge(f.repo, "other");
    f.write(FILE, "half finished\n");
    const point = await abortOperation(f.repo);
    expect(f.read(FILE)).toBe("ours\n");
    await restoreRecoveryPoint(f.repo, point!);
    expect(f.read(FILE)).toBe("half finished\n");
    await expect(abortOperation(f.repo)).rejects.toMatchObject({ code: "no-operation" });
  });

  it("takes one side, including a deletion", async () => {
    const f = diverged();
    await merge(f.repo, "other");
    await takeSide(f.repo, FILE, "theirs");
    expect(f.read(FILE)).toBe("theirs\n");
    expect(await listConflicts(f.repo)).toEqual([]);
    f.git("merge", "--abort");

    f.git("switch", "--quiet", "other");
    f.git("rm", "--quiet", FILE);
    f.git("commit", "--quiet", "-m", "delete");
    f.git("switch", "--quiet", "main");
    await merge(f.repo, "other");
    expect((await listConflicts(f.repo))[0]?.type).toBe("deleted-by-them");
    expect((await conflictVersions(f.repo, FILE)).theirs).toBeNull();
    await takeSide(f.repo, FILE, "theirs");
    expect(f.exists(FILE)).toBe(false);
  });
});

describe("rebase, cherry-pick, revert", () => {
  it("rebases through a conflict", async () => {
    const f = diverged();
    const outcome = await rebase(f.repo, "other");
    expect(outcome.result).toBe("conflicts");
    expect(outcome.recovery?.oid).toBe(f.ours);
    expect(await currentOperation(f.repo)).toBe("rebase");
    await resolveWithText(f.repo, FILE, "resolved\n");
    expect((await continueOperation(f.repo)).result).toBe("done");
    expect(f.git("log", "--format=%s")).toBe("ours\ntheirs\nbase\n");
  });

  it("can skip the commit that conflicts", async () => {
    const f = diverged();
    await rebase(f.repo, "other");
    expect((await skipCommit(f.repo)).result).toBe("done");
    expect(f.read(FILE)).toBe("theirs\n");
  });

  it.each(["rebase", "cherry-pick", "revert"] as const)("aborts %s", async (name) => {
    const f = diverged();
    const run = {
      rebase: () => rebase(f.repo, "other"),
      "cherry-pick": () => cherryPick(f.repo, [f.theirs]),
      revert: () => {
        f.commit("later", { [FILE]: "later\n" });
        return revert(f.repo, [f.ours]);
      },
    }[name];
    expect((await run()).result).toBe("conflicts");
    expect(await currentOperation(f.repo)).toBe(name);
    await abortOperation(f.repo);
    expect(await currentOperation(f.repo)).toBeNull();
    expect((await status(f.repo)).changes).toEqual([]);
  });

  it.each(["cherry-pick", "revert"] as const)("continues %s", async (name) => {
    const f = diverged();
    if (name === "revert") f.commit("later", { [FILE]: "later\n" });
    await (name === "revert" ? revert(f.repo, [f.ours]) : cherryPick(f.repo, [f.theirs]));
    await resolveWithText(f.repo, FILE, "resolved\n");
    expect((await continueOperation(f.repo)).result).toBe("done");
    expect(await currentOperation(f.repo)).toBeNull();
  });

  it("applies and reverts cleanly", async () => {
    const f = create();
    f.commit("base");
    f.git("switch", "--quiet", "-c", "other");
    const extra = f.commit("extra", { "e.txt": "e\n" });
    f.git("switch", "--quiet", "main");
    expect((await cherryPick(f.repo, [extra])).result).toBe("done");
    expect(f.exists("e.txt")).toBe(true);
    await revert(f.repo, ["HEAD"]);
    expect(f.exists("e.txt")).toBe(false);
  });

  it("resets hard with a way back for commits and files", async () => {
    const f = create();
    const first = f.commit("one", { "a.txt": "1\n" });
    const second = f.commit("two", { "a.txt": "2\n" });
    f.write("a.txt", "unsaved\n");
    f.write("new.txt", "new\n");
    const { head, files } = await reset(f.repo, first, "hard");
    expect(f.read("a.txt")).toBe("1\n");
    expect(head?.oid).toBe(second);
    await restoreRecoveryPoint(f.repo, files!);
    expect(f.read("a.txt")).toBe("unsaved\n");
    await restoreRecoveryPoint(f.repo, head!, "rescued");
    expect(f.git("rev-parse", "rescued").trim()).toBe(second);
  });
});

describe("stash", () => {
  it("saves including untracked files, shows, applies and drops", async () => {
    const f = create();
    f.commit("base", { "a.txt": "1\n" });
    expect(await saveStash(f.repo)).toBe(false);
    f.write("a.txt", "2\n");
    f.write("تازه.txt", "new\n");
    // A user's own prefix settings must not change the names that are read.
    f.git("config", "diff.noprefix", "true");
    f.git("config", "diff.mnemonicPrefix", "true");
    expect(await saveStash(f.repo, { message: "کار نیمه‌تمام" })).toBe(true);
    expect((await status(f.repo)).changes).toEqual([]);
    const [entry] = await listStashes(f.repo);
    expect(entry).toMatchObject({ selector: "stash@{0}" });
    expect(entry!.message).toContain("کار نیمه‌تمام");
    expect((await stashDiff(f.repo, "stash@{0}")).map((d) => d.path).sort()).toEqual([
      "a.txt",
      "تازه.txt",
    ]);
    expect(await applyStash(f.repo, "stash@{0}")).toBe("done");
    expect(await listStashes(f.repo)).toHaveLength(1);
    const point = await dropStash(f.repo, "stash@{0}");
    expect(await listStashes(f.repo)).toEqual([]);
    await restoreRecoveryPoint(f.repo, point);
    expect(await listStashes(f.repo)).toHaveLength(1);
  });

  it("keeps the entry when popping conflicts", async () => {
    const f = create();
    f.commit("base", { "a.txt": "1\n" });
    f.write("a.txt", "stashed\n");
    await saveStash(f.repo);
    f.commit("other", { "a.txt": "committed\n" });
    expect((await popStash(f.repo, "stash@{0}")).result).toBe("conflicts");
    expect(await listStashes(f.repo)).toHaveLength(1);
  });

  it("needs a first commit", async () => {
    const f = create();
    f.write("a.txt", "a");
    await expect(saveStash(f.repo)).rejects.toMatchObject({ code: "no-commits" });
  });
});
