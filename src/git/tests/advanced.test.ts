import { describe, expect, it } from "vitest";
import { githubSlug, listChecks } from "@/github/api";
import {
  compare,
  interactiveRebase,
  lfsPatterns,
  listRecoveryPoints,
  rebaseRange,
} from "..";
import { temporaryRepositories } from "./helpers";

const { create } = temporaryRepositories();

function three() {
  const temp = create();
  const base = temp.commit("base", { "base.txt": "0\n" });
  temp.commit("one", { "a.txt": "1\n" });
  temp.commit("two", { "b.txt": "2\n" });
  temp.commit("three", { "c.txt": "3\n" });
  return { temp, base, repo: temp.repo };
}
const subjects = (temp: ReturnType<typeof create>) =>
  temp.git("log", "--format=%s").trim().split("\n");

describe("tidying commits", () => {
  it("reorders, squashes, rewords and drops, keeping the old history", async () => {
    const { temp, base, repo } = three();
    const [one, two, three_] = await rebaseRange(repo, base);
    const old = temp.git("rev-parse", "HEAD").trim();
    await interactiveRebase(repo, base, [
      { oid: three_!.oid, action: "reword", message: "third first" },
      { oid: one!.oid, action: "squash" },
      { oid: two!.oid, action: "drop" },
    ]);
    expect(subjects(temp)).toEqual(["third first", "base"]);
    expect(temp.git("log", "-1", "--format=%b")).toContain("one");
    expect(temp.git("ls-files").trim().split("\n")).toEqual([
      "a.txt",
      "base.txt",
      "c.txt",
    ]);
    expect(temp.git("branch", "--show-current").trim()).toBe("main");
    expect((await listRecoveryPoints(repo))[0]!.oid).toBe(old);
  });

  it("changes nothing when a step conflicts", async () => {
    const temp = create();
    const base = temp.commit("base", { "a.txt": "0\n" });
    temp.commit("one", { "a.txt": "1\n" });
    temp.commit("two", { "a.txt": "2\n" });
    const { repo } = temp;
    const [one, two] = await rebaseRange(repo, base);
    const head = temp.git("rev-parse", "HEAD");
    for (const action of ["pick", "squash"] as const) {
      await expect(
        interactiveRebase(repo, base, [
          { oid: two!.oid, action: "pick" },
          { oid: one!.oid, action },
        ]),
      ).rejects.toMatchObject({ code: "rebase-failed" });
      expect(temp.git("rev-parse", "HEAD")).toBe(head);
      expect(temp.git("branch", "--show-current").trim()).toBe("main");
      expect(temp.git("status", "--porcelain")).toBe("");
    }
  });

  it("refuses uncommitted work and a squash with nothing before it", async () => {
    const { temp, base, repo } = three();
    const steps = (await rebaseRange(repo, base)).map((c) => ({
      oid: c.oid,
      action: "pick" as const,
    }));
    await expect(
      interactiveRebase(repo, base, [
        { ...steps[0]!, action: "squash" as never },
        ...steps.slice(1),
      ]),
    ).rejects.toMatchObject({ code: "rebase-plan" });
    temp.write("a.txt", "edited\n");
    await expect(interactiveRebase(repo, base, steps)).rejects.toMatchObject({
      code: "dirty-tree",
    });
  });
});

describe("comparing and helpers", () => {
  it("lists the commits and files of each side", async () => {
    const { temp, repo } = three();
    temp.git("switch", "--quiet", "--create=side", "HEAD~1");
    temp.commit("side work", { "side.txt": "s\n" });
    const result = await compare(repo, "main", "side");
    expect(result.onlyFrom.map((c) => c.subject)).toEqual(["three"]);
    expect(result.onlyTo.map((c) => c.subject)).toEqual(["side work"]);
    expect(result.files).toEqual([{ path: "side.txt", kind: "added" }]);
  });

  it("reads LFS rules and GitHub addresses", () => {
    expect(lfsPatterns("# x\n*.psd filter=lfs diff=lfs\n*.txt text\n")).toEqual([
      "*.psd",
    ]);
    const slug = { owner: "me", name: "app.js" };
    expect(githubSlug("https://github.com/me/app.js.git")).toEqual(slug);
    expect(githubSlug("git@github.com:me/app.js")).toEqual(slug);
    expect(githubSlug("https://github.com.evil.example/me/app.js")).toBeNull();
  });
});

describe("checks of a commit", () => {
  const reply = (status: number, body: object) => ({
    status,
    body: JSON.stringify(body),
    more: false,
  });
  it("uses Actions runs when the token may not read check runs", async () => {
    const run = { name: "CI", status: "completed", conclusion: "success" };
    const checks = await listChecks(
      {
        request: async (_, path) =>
          path.includes("check-runs")
            ? reply(403, { message: "Resource not accessible" })
            : path.includes("actions/runs")
              ? reply(200, { workflow_runs: [run] })
              : reply(200, { statuses: [] }),
      },
      { owner: "o", name: "n" },
      "abc",
    );
    expect(checks).toEqual([{ name: "CI", state: "passed", url: "" }]);
  });
});
