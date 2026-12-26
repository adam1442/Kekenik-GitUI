import { describe, expect, it } from "vitest";
import { temporaryRepositories } from "../tests/helpers";
import { log } from "../history";
import { LANE_COLORS, laneColor, MAIN_COLOR } from "./colors";
import { appendCommits, createLayout, layoutCommits, type GraphCommit } from "./layout";
import { branchName, decorations, mergedBranchName } from "./names";

/** `"m:a,b"` is commit `m` with parents `a` and `b`. */
const commits = (...specs: string[]): GraphCommit[] =>
  specs.map((spec) => {
    const [oid, parents] = spec.split(":");
    return { oid: oid!, parents: parents ? parents.split(",") : [] };
  });

/** `oid@lane from>to …`: the exact picture of each row. */
const picture = (rows: ReturnType<typeof layoutCommits>["rows"]) =>
  rows.map((row) =>
    [
      `${row.commit.oid}@${row.lane}`,
      ...row.edges.map((e) => `${e.from}>${e.to}`).sort(),
    ].join(" "),
  );

const draw = (specs: string[], primary?: string[]) =>
  picture(layoutCommits(commits(...specs), primary).rows);

describe("lane layout", () => {
  it("draws a straight line", () => {
    expect(draw(["c:b", "b:a", "a"])).toEqual(["c@0 0>0", "b@0 0>0", "a@0"]);
  });

  it("splits at a merge and joins at the fork", () => {
    expect(draw(["m:a,f", "f:a", "a"])).toEqual(["m@0 0>0 0>1", "f@1 0>0 1>0", "a@0"]);
  });

  it("keeps the main branch left when another branch is newer", () => {
    expect(draw(["f2:f1", "f1:base", "m:base", "base"], ["m"])).toEqual([
      "f2@1 1>1",
      "f1@1 1>1",
      "m@0 0>0 1>0",
      "base@0",
    ]);
  });

  it("moves a child of the main tip aside", () => {
    expect(draw(["f:m", "m:a", "a"], ["m"])).toEqual(["f@1 1>0", "m@0 0>0", "a@0"]);
  });

  it("puts a main tip merged into a branch on column 0", () => {
    expect(draw(["u:f,m", "f:a", "m:a", "a"], ["m"])).toEqual([
      "u@1 1>0 1>1",
      "f@1 0>0 1>1",
      "m@0 0>0 1>0",
      "a@0",
    ]);
  });

  it("reuses a lane after its branch ended", () => {
    expect(
      draw(["m2:m1,g", "g:m1", "m1:a,f", "f:a", "a"]).map((r) => r.split(" ")[0]),
    ).toEqual(["m2@0", "g@1", "m1@0", "f@1", "a@0"]);
  });

  it("never moves a line that passes by", () => {
    // Two side branches; the left one ends first and leaves a gap.
    expect(draw(["m:a,x,y", "x:a", "y:b", "a:b", "b"])).toEqual([
      "m@0 0>0 0>1 0>2",
      "x@1 0>0 1>1 2>2",
      "y@2 0>0 1>0 2>2",
      "a@0 0>0 2>0",
      "b@0",
    ]);
  });

  it("opens one lane per parent of an octopus merge", () => {
    expect(draw(["o:a,b,c,d", "d:r", "c:r", "b:r", "a:r", "r"])).toEqual([
      "o@0 0>0 0>1 0>2 0>3",
      "d@3 0>0 1>1 2>2 3>3",
      "c@2 0>0 1>1 2>2 3>3",
      "b@1 0>0 1>1 2>2 3>3",
      "a@0 0>0 1>0 2>0 3>0",
      "r@0",
    ]);
  });

  it("joins the lane that already waits for a second parent", () => {
    expect(draw(["x:b", "m:a,b", "b:a", "a"])).toEqual([
      "x@0 0>0",
      "m@1 0>0 1>0 1>1",
      "b@0 0>0 1>0",
      "a@0",
    ]);
  });

  it("handles several roots", () => {
    expect(draw(["m:a,z", "z", "a"])).toEqual(["m@0 0>0 0>1", "z@1 0>0", "a@0"]);
    expect(draw(["b:a", "a", "d:c", "c"])).toEqual(["b@0 0>0", "a@0", "d@0 0>0", "c@0"]);
  });

  it("leaves lines open for parents that are not loaded", () => {
    // A filtered or partly loaded history.
    expect(draw(["m:a,f", "f:gone"])).toEqual(["m@0 0>0 0>1", "f@1 0>0 1>1"]);
  });

  it("does not draw lines to a parent that was already shown", () => {
    expect(draw(["a", "b:a"])).toEqual(["a@0", "b@0"]);
  });

  it("ignores a commit repeated by a later page", () => {
    expect(draw(["b:a", "b:a", "a"])).toHaveLength(2);
  });

  it("gives the same picture page by page as in one go", () => {
    const all = commits(
      "o:a,b,c",
      "x:b",
      "c:d",
      "b:d",
      "a:d",
      "d:e,f",
      "f:g",
      "e:g",
      "g",
    );
    const whole = layoutCommits(all, ["a"]);
    for (const size of [1, 2, 4]) {
      let paged = createLayout(["a"]);
      for (let i = 0; i < all.length; i += size) {
        paged = appendCommits(paged, all.slice(i, i + size));
      }
      expect(paged.rows).toEqual(whole.rows);
    }
  });

  it("replaces only the row whose lines changed", () => {
    const first = appendCommits(createLayout(), commits("m:a,f", "f:a"));
    const second = appendCommits(first, commits("a"));
    expect(second.rows[0]).toBe(first.rows[0]);
    expect(second.rows[1]).not.toBe(first.rows[1]);
    expect(first.rows[1]!.edges.map((e) => e.to)).toEqual([0, 1]);
  });

  it("colours lines by branch, main always blue", () => {
    const { rows } = layoutCommits(
      [
        { oid: "f", parents: ["a"], refs: ["refs/heads/feat/x"] },
        { oid: "m", parents: ["a", "s"], subject: "Merge branch 'side'" },
        { oid: "s", parents: ["a"] },
        { oid: "a", parents: [] },
      ],
      ["m"],
    );
    expect(rows.map((r) => r.branch)).toEqual(["feat/x", null, "side", null]);
    expect(rows[1]!.color).toBe(MAIN_COLOR);
    expect(rows[3]!.color).toBe(MAIN_COLOR);
    expect(rows[0]!.color).toBe(laneColor("feat/x"));
    expect(rows[2]!.color).not.toBe(rows[0]!.color);
    expect(rows[2]!.color).not.toBe(MAIN_COLOR);
  });

  it("does not repeat a colour among lanes that are open together", () => {
    const parents = Array.from({ length: LANE_COLORS - 1 }, (_, i) => `p${i}`);
    const { rows } = layoutCommits([{ oid: "o", parents }]);
    const colors = rows[0]!.edges.slice(1).map((e) => e.color);
    expect(new Set(colors).size).toBe(colors.length);
  });
});

describe("names", () => {
  it("turns decorations into pills, the current branch first", () => {
    const refs = [
      "refs/tags/v1",
      "HEAD",
      "refs/heads/main",
      "refs/remotes/origin/main",
      "refs/remotes/origin/HEAD",
      "grafted",
    ];
    expect(decorations(refs).map((d) => [d.kind, d.name, d.current])).toEqual([
      ["branch", "main", true],
      ["tag", "v1", false],
      ["remote", "origin/main", false],
    ]);
    expect(decorations(["HEAD"])[0]!.kind).toBe("head");
    expect(branchName(["refs/remotes/origin/feat/a"])).toBe("feat/a");
  });

  it("reads the branch from a merge message", () => {
    expect(mergedBranchName("Merge branch 'a/b' into main")).toBe("a/b");
    expect(mergedBranchName("Merge pull request #4 from me/fix/x")).toBe("fix/x");
    expect(mergedBranchName("Merge the two files")).toBeNull();
  });
});

describe("real history", () => {
  const temp = temporaryRepositories();

  it("lays out a repository with branches, an octopus merge and two roots", async () => {
    const t = temp.create();
    t.commit("base", { "base.txt": "1" });
    for (const name of ["one", "two"]) {
      t.git("switch", "--quiet", "--create", name, "main");
      t.commit(name, { [`${name}.txt`]: name });
    }
    t.git("switch", "--quiet", "main");
    t.git("merge", "--quiet", "--no-ff", "-m", "octopus", "one", "two");
    t.git("switch", "--quiet", "--orphan", "docs");
    t.commit("other root", { "docs.txt": "d" });

    const { commits: list } = await log(t.repo, { all: true });
    const main = list.find((c) => c.subject === "octopus")!;
    const { rows, width } = layoutCommits(list, [main.oid]);
    const row = (subject: string) => rows.find((r) => r.commit.subject === subject)!;
    expect(row("octopus").lane).toBe(0);
    expect(row("base").lane).toBe(0);
    expect(row("octopus").edges.filter((e) => e.from === 0 && e.to > 0)).toHaveLength(2);
    expect(row("one").lane).not.toBe(row("two").lane);
    expect(width).toBeLessThanOrEqual(4);
  });

  it("lays out a shallow clone, whose oldest commit has no parents", async () => {
    const source = temp.create();
    for (const n of [1, 2, 3, 4]) source.commit(`c${n}`, { "a.txt": `${n}` });
    const folder = temp.folder("kekenik shallow ");
    const url = `file://${source.root.replace(/\\/g, "/")}`;
    source.git("clone", "--quiet", "--depth=2", url, folder);
    const { commits: list } = await log({ ...source.repo, path: folder }, { all: true });
    expect(list).toHaveLength(2);
    expect(list[1]!.parents).toEqual([]);
    expect(list[1]!.refs).toContain("grafted");
    expect(picture(layoutCommits(list).rows).map((r) => r.split(" ").length)).toEqual([
      2, 1,
    ]);
  });
});

describe("branches stacked on each other", () => {
  const stacked = () => {
    const list = commits("c:b", "b:a", "a:base", "base");
    list[0]!.refs = ["refs/heads/third"];
    list[1]!.refs = ["refs/heads/second"];
    list[2]!.refs = ["refs/heads/first", "refs/remotes/origin/first"];
    list[3]!.refs = ["refs/heads/main"];
    return layoutCommits(list, ["base"]).rows;
  };

  it("gives each branch its own name and colour", () => {
    const rows = stacked();
    expect(rows.map((r) => r.branch)).toEqual(["third", "second", "first", "main"]);
    expect(new Set(rows.map((r) => r.color)).size).toBe(4);
    expect(rows.at(-1)!.color).toBe(MAIN_COLOR);
  });

  it("keeps one line for a branch and its copy on the server", () => {
    const list = commits("b:a", "a");
    list[0]!.refs = ["refs/heads/work"];
    list[1]!.refs = ["refs/remotes/origin/work"];
    const [b, a] = layoutCommits(list).rows;
    expect(a!.line).toBe(b!.line);
  });
});
