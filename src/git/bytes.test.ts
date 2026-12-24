import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  decodeBytes,
  encodeText,
  nodeGitRunner,
  tempRepository,
} from "@/test/git-runner";
import { displayPath } from "./bytes";
import { loadSnapshot } from "./workflows";

describe("bytes that are not UTF-8", () => {
  it("round-trips and displays safely", () => {
    for (const bytes of [
      Buffer.from("سلام é"),
      Buffer.from([0x63, 0xe9, 0xff, 0x2e]),
      Buffer.from("\u{10FF80}"),
    ]) {
      expect(encodeText(decodeBytes(bytes))).toEqual(bytes);
    }
    expect(displayPath(decodeBytes(Buffer.from([0x61, 0xe9])))).toBe("a\uFFFD");
  });

  // Only Linux file systems accept arbitrary bytes in names.
  it.runIf(process.platform === "linux")("can be staged again", async () => {
    const repo = tempRepository();
    try {
      const name = Buffer.from("caf\xe9.txt", "latin1");
      writeFileSync(Buffer.concat([Buffer.from(`${repo.root}/`), name]), "x");
      const [change] = (await loadSnapshot(nodeGitRunner, repo.root)).changes;
      const added = await nodeGitRunner.run(
        repo.root,
        ["add", "--pathspec-from-file=-", "--pathspec-file-nul"],
        { stdin: `${change.path}\0` },
      );
      expect(added.code).toBe(0);
      const after = await loadSnapshot(nodeGitRunner, repo.root);
      expect(after.changes).toMatchObject([{ path: change.path, kind: "added" }]);
    } finally {
      repo.remove();
    }
  });
});
