import { afterEach, describe, expect, it, vi } from "vitest";
import { markTokens, parseTokens } from "@/features/changes/highlight";
import { diffRows } from "@/features/changes/rows";
import { wordDiff } from "@/features/changes/words";
import { encodeBytes } from "@/git/bytes";
import { parsePatch } from "@/git/patch";
import type { RepositorySnapshot } from "@/git/types";
import { decodeBytes } from "@/test/git-runner";
import { parseSettings } from "@/stores/settings";
import { debouncedRefresh } from "./auto-refresh";
import { composeMessage, invalidCoauthors, splitMessage } from "./commit-message";
import { syncState } from "./sync-state";

const repository: RepositorySnapshot = {
  path: "/p",
  name: "p",
  branches: ["main"],
  remotes: ["origin"],
  branch: "main",
  upstream: "origin/main",
  head: "abc",
  ahead: 0,
  behind: 0,
  changes: [],
};

describe("sync button", () => {
  it("offers the one thing that makes sense", () => {
    const kind = (patch: Partial<RepositorySnapshot>) =>
      syncState({ ...repository, ...patch }).kind;
    expect(kind({})).toBe("fetch");
    expect(kind({ ahead: 1 })).toBe("push");
    expect(kind({ behind: 1 })).toBe("pull");
    expect(kind({ ahead: 1, behind: 1 })).toBe("sync");
    expect(kind({ upstream: null })).toBe("publish-branch");
    expect(kind({ upstream: null, head: null })).toBe("fetch");
    expect(kind({ branch: null, upstream: null })).toBe("fetch");
    expect(kind({ remotes: [], upstream: null })).toBe("publish-repo");
  });
});

describe("commit message", () => {
  const draft = {
    summary: " Fix it ",
    description: "Why.\n",
    coauthors: "Ada <ada@example.com>\n\nBob <bob@example.com>",
  };

  it("puts co-authors into trailers and reads them back", () => {
    const message = composeMessage(draft);
    expect(message).toBe(
      "Fix it\n\nWhy.\n\nCo-authored-by: Ada <ada@example.com>\nCo-authored-by: Bob <bob@example.com>",
    );
    const [subject, , ...body] = message.split("\n");
    expect(splitMessage(subject!, body.join("\n"))).toEqual({
      summary: "Fix it",
      description: "Why.",
      coauthors: "Ada <ada@example.com>\nBob <bob@example.com>",
    });
  });

  it("refuses co-authors without an address", () => {
    expect(invalidCoauthors("Ada <ada@example.com>\nBob")).toEqual(["Bob"]);
  });

  it("survives damaged drafts in the settings file", () => {
    const { drafts, pullMode } = parseSettings(
      '{"drafts":{"/p":{"summary":3},"/q":null},"pullMode":"force"}',
    );
    expect(drafts["/p"]).toEqual({ summary: "", description: "", coauthors: "" });
    expect(pullMode).toBe("ff-only");
  });
});

describe("diff display", () => {
  const [file] = parsePatch(
    "diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -1,3 +1,4 @@\n same\n-const a = 1;\n+const a = 2;\n+more\n last\n",
  );

  it("marks only the words that changed", () => {
    expect(wordDiff("const a = 1;", "const a = 2;")).toEqual({
      before: [[10, 11]],
      after: [[10, 11]],
    });
    expect(wordDiff("alpha beta", "something else entirely")).toBeNull();
  });

  it("keeps line indexes in both layouts", () => {
    expect(diffRows(file!, false).map((r) => r.type)).toEqual([
      "hunk",
      ...Array<string>(5).fill("line"),
    ]);
    const split = diffRows(file!, true);
    expect(split[2]).toMatchObject({ left: { index: 1 }, right: { index: 2 } });
    expect(split[3]).toMatchObject({ left: undefined, right: { index: 3 } });
  });

  it("combines syntax colours with changed words", () => {
    const tokens = parseTokens('<span class="hljs-keyword">const</span> a &lt; 2');
    expect(tokens).toEqual([
      { text: "const", className: "hljs-keyword" },
      { text: " a < 2", className: undefined },
    ]);
    const marked = markTokens(tokens, [[3, 7]]);
    expect(marked.map((m) => [m.text, m.changed])).toEqual([
      ["con", false],
      ["st", true],
      [" a", true],
      [" < 2", false],
    ]);
  });

  it("restores the bytes of files that are not UTF-8", () => {
    const bytes = Uint8Array.from([0x89, 0x50, 0, 0xff, 0xc3, 0xa9, 0xfe]);
    expect(encodeBytes(decodeBytes(bytes))).toEqual(bytes);
  });
});

describe("automatic refresh", () => {
  afterEach(() => vi.useRealTimers());

  it("runs once per burst and repeats only for changes made meanwhile", async () => {
    vi.useFakeTimers();
    let finish = () => {};
    const refresh = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { trigger } = debouncedRefresh(refresh, 100);
    trigger();
    trigger();
    await vi.advanceTimersByTimeAsync(100);
    expect(refresh).toHaveBeenCalledTimes(1);
    trigger();
    await vi.advanceTimersByTimeAsync(500);
    expect(refresh).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(100);
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
