import { expect, it } from "vitest";
import * as args from "../args";

const oid = "0123456789abcdef0123456789abcdef01234567";
const NAME = "پوشه ها/a file.txt";
const URL = "https://github.com/owner/repo.git";

/**
 * One of every command the engine can build. The Rust tests read the file and
 * check that the allowlist accepts each line.
 */
it("matches the commands the Rust allowlist is tested against", async () => {
  const commands: string[][] = [
    args.statusArgs(),
    args.refArgs("refs/heads", "refs/remotes", "refs/tags"),
    args.localBranchArgs(),
    args.mergedRefArgs("HEAD", "refs/heads", "refs/remotes"),
    args.mergeTreeArgs("HEAD", "feature"),
    args.containsArgs(oid),
    args.remoteListArgs(),
    args.remoteConfigArgs(),
    args.remoteAddArgs("origin", URL),
    args.remoteRemoveArgs("origin"),
    args.remoteRenameArgs("origin", "upstream"),
    args.remoteSetUrlArgs("origin", "git@github.com:owner/repo.git"),
    args.initArgs("main"),
    args.cloneArgs(URL, "repo"),
    args.cloneArgs("C:\\repos\\x", "پروژه من", "main"),
    args.topLevelArgs(),
    ["rev-parse", "--verify", "--quiet", "refs/heads/main"],
    ["rev-parse", "--verify", "--quiet", "HEAD~1"],
    ["rev-parse", "--git-dir"],
    args.addArgs(),
    args.intentToAddArgs(NAME),
    args.addAllArgs(),
    args.restoreArgs({ staged: true }),
    args.restoreArgs({ source: "HEAD", staged: true, worktree: true }),
    args.removeCachedArgs(),
    args.removeArgs(),
    args.cleanArgs([NAME, "a[1].txt"]),
    args.applyArgs({ cached: true, reverse: true }),
    args.applyArgs({ reverse: true }),
    args.commitArgs({}),
    args.commitArgs({ amend: true, keepMessage: true }),
    args.blobArgs(":0:" + NAME),
    args.blobArgs("HEAD:images/a.png"),
    args.diffArgs({ paths: [NAME] }),
    args.diffArgs({ staged: true }),
    args.diffArgs({ from: oid, to: oid }),
    [...args.diffArgs({}), "--", ".", ":(exclude,literal)big.txt"],
    args.numstatArgs({ staged: true, paths: [NAME] }),
    args.nameStatusArgs({ from: oid, to: oid }),
    args.emptyTreeArgs(),
    args.logArgs({}),
    args.logArgs({ byDate: true }),
    args.logArgs({ all: true, skip: 200, revisions: ["main..other"] }),
    args.logArgs({ follow: NAME }),
    args.logArgs({ all: true, grep: "-x y", author: "--exec=a" }),
    args.logArgs({ files: ["*[aA]*"] }),
    args.reflogArgs(100),
    args.showArgs("HEAD"),
    args.stageContentArgs(2, NAME),
    args.blameArgs(NAME),
    args.blameArgs(NAME, oid),
    args.leftRightCountArgs("HEAD", "origin/main"),
    args.branchCreateArgs("ویژگی", oid),
    args.branchRenameArgs("a", "b"),
    args.branchDeleteArgs("a", true),
    args.setUpstreamArgs("a", "origin/a"),
    args.setUpstreamArgs("a", null),
    args.switchArgs("main"),
    args.switchCreateArgs("a", "origin/a", true),
    args.switchDetachArgs(oid),
    args.fetchArgs("origin"),
    args.pushArgs("origin", ["refs/heads/a:refs/heads/a"], {
      setUpstream: true,
      lease: { ref: "refs/heads/a", oid },
    }),
    args.pushArgs("origin", ["refs/tags/v1"], { delete: true }),
    ...(["default", "ff-only", "no-ff", "squash"] as const).map((style) =>
      args.mergeArgs("refs/remotes/origin/main", style),
    ),
    args.rebaseArgs("origin/main"),
    args.cherryPickArgs([oid, oid], 1),
    args.revertArgs([oid], 1),
    args.cherryPickNoCommitArgs(oid),
    args.sequenceArgs("merge", "continue"),
    args.sequenceArgs("merge", "abort"),
    ...(["rebase", "cherry-pick", "revert"] as const).flatMap((operation) =>
      (["continue", "abort", "skip"] as const).map((step) =>
        args.sequenceArgs(operation, step),
      ),
    ),
    ...(["soft", "mixed", "hard"] as const).map((mode) => args.resetArgs(mode, oid)),
    args.unmergedArgs(),
    args.stagedFilesArgs(),
    args.checkoutSideArgs("ours", NAME),
    args.checkoutSideArgs("theirs", ":odd"),
    args.stashListArgs(),
    args.stashPushArgs({
      message: "-کار من",
      includeUntracked: true,
      keepIndex: true,
      paths: [NAME],
    }),
    args.stashApplyArgs("stash@{1}", true),
    args.stashDropArgs("stash@{0}"),
    args.stashStoreArgs("dropped", oid),
    args.diffArgs({ from: "stash@{0}^1", to: "stash@{0}" }),
    args.tagCreateArgs("v1", "HEAD", true),
    args.tagCreateArgs("v1", oid, false),
    args.tagDeleteArgs("v1"),
    args.updateRefArgs("refs/kekenik/backup/1-1/head/x", oid),
    args.updateRefArgs("refs/tags/v1", oid),
    args.deleteRefArgs("HEAD"),
    args.deleteRefArgs("refs/kekenik/backup/1-1/head/x"),
    args.hashFileArgs(NAME),
    args.hashStdinArgs(),
    args.makeTreeArgs(),
    args.writeTreeArgs(),
    args.commitTreeArgs(oid, "Kekenik safety copy: x"),
    args.commitTreeArgs(oid, "Kekenik safety copy: x", oid),
    args.listTreeArgs(oid),
  ];
  await expect(
    `[\n${commands.map((c) => `  ${JSON.stringify(c)}`).join(",\n")}\n]\n`,
  ).toMatchFileSnapshot("../../../src-tauri/core/git-commands.json");
});

it("refuses values that would be read as options", () => {
  expect(() => args.switchArgs("--force")).toThrow();
  expect(() => args.pushArgs("origin", ["+main"])).toThrow();
  expect(() => args.pushArgs("origin", [":main"])).toThrow();
});
